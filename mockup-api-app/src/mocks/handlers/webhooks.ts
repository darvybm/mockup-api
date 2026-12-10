import { fakerES_MX as faker } from "@faker-js/faker";
import { http, HttpResponse } from "msw";

import { previewOf } from "@/features/webhooks/webhook-content";
import { newEventId } from "@/features/webhooks/webhook-payload";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import { newId, notFound, nowIso, readJson, sessionUser, unauthorized, Validator } from "../http";
import type { StoredWebhook, StoredWebhookDelivery } from "../types";
import {
  DEFAULT_DELIVERY,
  dataOf,
  defaultContent,
  defaultSignature,
  deliveryHeaders,
  newControlKey,
  newSecret,
  NO_WEBHOOK_CHAOS,
} from "../webhook-seed";
import { ownedProject } from "./projects";

const PATH = "/api/projects/:projectId/webhooks";
const STATUSES: ReadonlySet<string> = new Set(["ACTIVE", "PAUSED"]);
const EVENTS: ReadonlySet<string> = new Set(["CREATED", "UPDATED", "DELETED"]);
const OUTCOMES: ReadonlySet<string> = new Set(["OK", "FAILED", "RETRYING"]);
/** A schedule sends at most every 10 seconds, at least once a week. */
const EVERY_MIN = 10;
const EVERY_MAX = 7 * 24 * 3600;
const HOUR = 3_600_000;

function context(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

function webhookOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = context(params.projectId);
  if (project instanceof Response) return project;
  return (
    db.state.webhooks.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    ) ?? notFound("Webhook")
  );
}

/** What the list returns: the stored webhook without its project or settings. */
function summaryOf({
  projectId: _projectId,
  content: _content,
  delivery: _delivery,
  signature: _signature,
  chaos: _chaos,
  controlKey: _controlKey,
  ...webhook
}: StoredWebhook) {
  return webhook;
}

/** What the page gets: the whole webhook, without its project. */
function detailOf({ projectId: _projectId, ...webhook }: StoredWebhook) {
  return webhook;
}

function attemptOf({
  webhookId: _webhookId,
  request: _request,
  response: _response,
  nextAttemptAt: _next,
  ...attempt
}: StoredWebhookDelivery) {
  return attempt;
}

function isHttpUrl(value: unknown) {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Whether a trigger is complete and names things the project has. */
function validTrigger(trigger: unknown, projectId: string): trigger is Schemas["WebhookTrigger"] {
  if (typeof trigger !== "object" || trigger === null || !("kind" in trigger)) return false;
  const value: Partial<Record<string, unknown>> = { ...trigger };
  switch (value.kind) {
    case "RESOURCE": {
      return (
        db.state.resources.some(
          (resource) =>
            resource.projectId === projectId && resource.basePath === value.resourcePath,
        ) &&
        Array.isArray(value.events) &&
        value.events.length > 0 &&
        value.events.every((event) => typeof event === "string" && EVENTS.has(event))
      );
    }
    case "STREAM": {
      return (
        db.state.streams.some(
          (stream) => stream.projectId === projectId && stream.id === value.streamId,
        ) &&
        (value.eventType === null || typeof value.eventType === "string")
      );
    }
    case "SCHEDULE": {
      return (
        Number.isInteger(value.everySeconds) &&
        Number(value.everySeconds) >= EVERY_MIN &&
        Number(value.everySeconds) <= EVERY_MAX
      );
    }
    case "MANUAL": {
      return true;
    }
    default: {
      return false;
    }
  }
}

/** Counts a new attempt in the webhook's summary: its hour, today and the last one. */
function record(webhook: StoredWebhook, attempt: StoredWebhookDelivery) {
  const hourStart = Date.parse(attempt.at) - (Date.parse(attempt.at) % HOUR);
  const iso = new Date(hourStart).toISOString();
  const last = webhook.recent.at(-1);
  if (last?.at !== iso) {
    webhook.recent = [...webhook.recent.slice(1), { at: iso, ok: 0, failed: 0 }];
  }
  const bucket = webhook.recent.at(-1);
  if (bucket) {
    if (attempt.outcome === "OK") bucket.ok += 1;
    else bucket.failed += 1;
  }
  webhook.deliveriesToday += 1;
  webhook.lastDelivery = {
    at: attempt.at,
    statusCode: attempt.statusCode,
    durationMs: attempt.durationMs,
  };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The chaos that touches a delivery, rolled for each kind turned on, or null. */
function chaosFor(webhook: StoredWebhook): Schemas["WebhookChaosKind"] | null {
  const { chaos } = webhook;
  const shares: [Schemas["WebhookChaosKind"], number][] = [
    ["INVALID_SIGNATURE", chaos.invalidSignaturePercent],
    ["BROKEN_JSON", chaos.brokenJsonPercent],
    ["MISSING_FIELDS", chaos.missingFieldsPercent],
    ["DUPLICATES", chaos.duplicatePercent],
    ["OUT_OF_ORDER", chaos.outOfOrderPercent],
    ["DELAY", chaos.delayPercent],
  ];
  const hit = shares.find(
    ([kind, percent]) => chaos.active.includes(kind) && faker.number.float({ max: 100 }) < percent,
  );
  return hit?.[0] ?? null;
}

/** The body as the chaos leaves it; a bad signature spoils the header instead. */
function spoiled(
  kind: Schemas["WebhookChaosKind"],
  body: string,
  headers: Record<string, string>,
  signatureHeader: string,
): string {
  switch (kind) {
    case "BROKEN_JSON": {
      return body.slice(0, Math.max(1, Math.floor(body.length / 2)));
    }
    case "MISSING_FIELDS": {
      try {
        const parsed: unknown = JSON.parse(body);
        if (!isObject(parsed)) return body;
        const target = isObject(parsed.data) ? parsed.data : parsed;
        for (const key of Object.keys(target).slice(0, 2)) delete target[key];
        return JSON.stringify(parsed, null, 2);
      } catch {
        return body;
      }
    }
    case "INVALID_SIGNATURE": {
      if (headers[signatureHeader]) {
        headers[signatureHeader] = headers[signatureHeader].replaceAll(
          /[0-9a-f]{64}/g,
          "0".repeat(64),
        );
      }
      return body;
    }
    default: {
      return body;
    }
  }
}

/** An attempt sent by hand, answered at once by the stand-in app. */
function sendNow(
  webhook: StoredWebhook,
  eventId = newEventId(),
  attempt = 1,
  /** A redelivery sends the same event as before. */
  again?: { type: string; body: string },
) {
  const at = new Date();
  const id = newId();
  const data = dataOf(
    webhook.trigger,
    webhook.projectId,
    db.state.streams,
    db.state.resources,
    webhook.content.manualData,
  );
  const sent = again ?? previewOf(webhook.content, { id: eventId, at, data });
  const { type } = sent;
  const headers = deliveryHeaders(webhook, type, id, at);
  const chaos = again ? null : chaosFor(webhook);
  const body = chaos ? spoiled(chaos, sent.body, headers, webhook.signature.header) : sent.body;
  // The stand-in app rejects what it cannot read or trust.
  const rejected = chaos === "INVALID_SIGNATURE" || chaos === "BROKEN_JSON";
  const ok = !rejected && faker.number.float() > 0.1;
  const statusCode = ok ? 200 : rejected ? 400 : 500;
  const delivery: StoredWebhookDelivery = {
    id,
    webhookId: webhook.id,
    eventId,
    eventType: type,
    at: at.toISOString(),
    attempt,
    maxAttempts: webhook.delivery.retries.enabled ? webhook.delivery.retries.maxAttempts : 1,
    statusCode,
    durationMs: faker.number.int({ min: 40, max: 600 }),
    outcome: ok ? "OK" : "FAILED",
    manual: true,
    chaos,
    request: {
      method: webhook.delivery.method,
      url: webhook.url,
      headers,
      body,
    },
    response: {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        ok ? { received: true } : { error: rejected ? "Bad Request" : "Internal Server Error" },
      ),
    },
    nextAttemptAt: null,
  };
  db.state.webhookDeliveries.push(delivery);
  record(webhook, delivery);
  return delivery;
}

export const webhookHandlers = [
  http.get(PATH, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const webhooks = db.state.webhooks.filter((webhook) => webhook.projectId === project.id);
    return HttpResponse.json(webhooks.map(summaryOf));
  }),

  http.post(PATH, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["WebhookRequest"]>>(request);
    if (body instanceof Response) return body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const invalid = new Validator()
      .check("name", name.length > 0 && name.length <= 100, "is required, up to 100 characters")
      .check("url", isHttpUrl(body.url), "must be an http or https address")
      .check("trigger", validTrigger(body.trigger, project.id), "must be a complete trigger")
      .check(
        "status",
        typeof body.status === "string" && STATUSES.has(body.status),
        "must be ACTIVE or PAUSED",
      )
      .response();
    if (invalid || !body.url || !body.trigger || !body.status) return invalid;
    const now = Date.now();
    const hourStart = now - (now % HOUR);
    const webhook: StoredWebhook = {
      id: newId(),
      projectId: project.id,
      name,
      icon: body.icon ?? null,
      url: body.url,
      status: body.status,
      trigger: body.trigger,
      deliveriesToday: 0,
      recent: Array.from({ length: 24 }, (_, hour) => ({
        at: new Date(hourStart - (23 - hour) * HOUR).toISOString(),
        ok: 0,
        failed: 0,
      })),
      lastDelivery: null,
      updatedAt: nowIso(),
      content: defaultContent(body.trigger),
      delivery: DEFAULT_DELIVERY,
      signature: defaultSignature(),
      chaos: NO_WEBHOOK_CHAOS,
      controlKey: newControlKey(),
    };
    db.state.webhooks.push(webhook);
    db.commit();
    return HttpResponse.json(summaryOf(webhook), { status: 201 });
  }),

  http.get(`${PATH}/:id`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    return HttpResponse.json(detailOf(webhook));
  }),

  http.put(`${PATH}/:id`, async ({ params, request }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const body = await readJson<Partial<Schemas["WebhookUpdateRequest"]>>(request);
    if (body instanceof Response) return body;
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const invalid = new Validator()
      .check("name", name.length > 0 && name.length <= 100, "is required, up to 100 characters")
      .check("url", isHttpUrl(body.url), "must be an http or https address")
      .check("trigger", validTrigger(body.trigger, webhook.projectId), "must be a complete trigger")
      .check(
        "content",
        typeof body.content?.eventType === "string" &&
          body.content.eventType.trim().length > 0 &&
          typeof body.content.manualData === "object" &&
          body.content.manualData !== null &&
          !Array.isArray(body.content.manualData),
        "needs an event type and manual data as an object",
      )
      .check(
        "delivery",
        body.delivery !== undefined &&
          body.delivery.delayMinMs >= 0 &&
          body.delivery.delayMaxMs >= body.delivery.delayMinMs &&
          body.delivery.delayMaxMs <= 300_000 &&
          body.delivery.timeoutMs >= 1000 &&
          body.delivery.timeoutMs <= 60_000 &&
          (!body.delivery.retries.enabled ||
            (body.delivery.retries.maxAttempts >= 2 &&
              body.delivery.retries.maxAttempts <= 10 &&
              body.delivery.retries.initialDelaySeconds >= 1 &&
              body.delivery.retries.multiplier >= 1 &&
              body.delivery.retries.multiplier <= 10)),
        "must be a valid delivery",
      )
      .check(
        "signature",
        body.signature !== undefined &&
          (!body.signature.enabled || body.signature.header.trim().length > 0),
        "needs a header when it is on",
      )
      .response();
    if (
      invalid ||
      !body.url ||
      !body.trigger ||
      !body.content ||
      !body.delivery ||
      !body.signature ||
      !body.chaos
    ) {
      return invalid;
    }
    webhook.name = name;
    webhook.icon = body.icon ?? null;
    webhook.url = body.url;
    webhook.trigger = body.trigger;
    webhook.content = body.content;
    webhook.delivery = body.delivery;
    webhook.signature = body.signature;
    webhook.chaos = body.chaos;
    webhook.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(detailOf(webhook));
  }),

  http.delete(`${PATH}/:id`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    db.state.webhooks = db.state.webhooks.filter((candidate) => candidate.id !== webhook.id);
    db.state.webhookDeliveries = db.state.webhookDeliveries.filter(
      (delivery) => delivery.webhookId !== webhook.id,
    );
    db.commit();
    return new HttpResponse(null, { status: 204 });
  }),

  http.patch(`${PATH}/:id`, async ({ params, request }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const body = await readJson<Partial<Schemas["WebhookStatusRequest"]>>(request);
    if (body instanceof Response) return body;
    const invalid = new Validator()
      .check(
        "status",
        typeof body.status === "string" && STATUSES.has(body.status),
        "must be ACTIVE or PAUSED",
      )
      .response();
    if (invalid || !body.status) return invalid;
    webhook.status = body.status;
    webhook.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(summaryOf(webhook));
  }),

  // Sends an event now, whatever the trigger and even when paused: it is asked for by hand.
  http.post(`${PATH}/:id/send`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const delivery = sendNow(webhook);
    db.commit();
    return HttpResponse.json(attemptOf(delivery), { status: 202 });
  }),

  http.get(`${PATH}/:id/deliveries`, ({ params, request }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const query = new URL(request.url).searchParams;
    const page = Math.max(0, Number(query.get("page") ?? 0) || 0);
    const size = Math.min(100, Math.max(1, Number(query.get("size") ?? 20) || 20));
    const outcome = query.get("outcome");
    const q = (query.get("q") ?? "").trim().toLowerCase();
    // The latest attempt of each event stands for it.
    const latest = new Map<string, StoredWebhookDelivery>();
    for (const delivery of db.state.webhookDeliveries) {
      if (delivery.webhookId !== webhook.id) continue;
      const current = latest.get(delivery.eventId);
      if (!current || Date.parse(delivery.at) > Date.parse(current.at)) {
        latest.set(delivery.eventId, delivery);
      }
    }
    const events = [...latest.values()]
      .filter(
        (delivery) =>
          !q ||
          delivery.eventId.toLowerCase().includes(q) ||
          delivery.eventType.toLowerCase().includes(q),
      )
      .toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at));
    const outcomes = { OK: 0, FAILED: 0, RETRYING: 0 };
    for (const delivery of events) outcomes[delivery.outcome] += 1;
    const all = events.filter(
      (delivery) => !outcome || !OUTCOMES.has(outcome) || delivery.outcome === outcome,
    );
    return HttpResponse.json({
      content: all.slice(page * size, page * size + size).map(attemptOf),
      totalElements: all.length,
      totalPages: Math.ceil(all.length / size),
      outcomes,
    });
  }),

  http.get(`${PATH}/:id/deliveries/:deliveryId`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const delivery = db.state.webhookDeliveries.find(
      (candidate) => candidate.webhookId === webhook.id && candidate.id === params.deliveryId,
    );
    if (!delivery) return notFound("Delivery");
    const { webhookId: _webhookId, ...detail } = delivery;
    const attempts = db.state.webhookDeliveries
      .filter(
        (candidate) => candidate.webhookId === webhook.id && candidate.eventId === delivery.eventId,
      )
      .toSorted((a, b) => Date.parse(a.at) - Date.parse(b.at))
      .map(attemptOf);
    return HttpResponse.json({ ...detail, attempts });
  }),

  // Sends the same event again, as one more attempt by hand.
  http.post(`${PATH}/:id/deliveries/:deliveryId/redeliver`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    const delivery = db.state.webhookDeliveries.find(
      (candidate) => candidate.webhookId === webhook.id && candidate.id === params.deliveryId,
    );
    if (!delivery) return notFound("Delivery");
    const attempts = db.state.webhookDeliveries.filter(
      (candidate) => candidate.eventId === delivery.eventId,
    ).length;
    const sent = sendNow(webhook, delivery.eventId, attempts + 1, {
      type: delivery.eventType,
      body: delivery.request.body,
    });
    db.commit();
    return HttpResponse.json(attemptOf(sent), { status: 202 });
  }),

  http.post(`${PATH}/:id/secret`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    webhook.signature = { ...webhook.signature, secret: newSecret() };
    db.commit();
    return HttpResponse.json(detailOf(webhook));
  }),

  http.post(`${PATH}/:id/control-key`, ({ params }) => {
    const webhook = webhookOf(params);
    if (webhook instanceof Response) return webhook;
    webhook.controlKey = newControlKey();
    db.commit();
    return HttpResponse.json(detailOf(webhook));
  }),
];
