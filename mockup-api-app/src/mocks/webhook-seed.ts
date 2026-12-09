import { fakerES_MX as faker } from "@faker-js/faker";

import { previewOf } from "@/features/webhooks/webhook-content";
import type { Schemas } from "@/lib/api/client";

import type {
  StoredProject,
  StoredResource,
  StoredStream,
  StoredWebhook,
  StoredWebhookDelivery,
} from "./types";

type Trigger = Schemas["WebhookTrigger"];
type Content = Schemas["WebhookContent"];
type Delivery = Schemas["WebhookDelivery"];
type Signature = Schemas["WebhookSignature"];

const HOUR = 3_600_000;
/** Attempts kept per webhook in the sample data. */
const SAMPLE_ATTEMPTS = 60;

export const NO_WEBHOOK_CHAOS: Schemas["WebhookChaos"] = {
  active: [],
  duplicatePercent: 5,
  outOfOrderPercent: 10,
  delayPercent: 10,
  delayMs: 5000,
  invalidSignaturePercent: 5,
  brokenJsonPercent: 2,
  missingFieldsPercent: 5,
  burstSize: 10,
};

export const DEFAULT_DELIVERY: Delivery = {
  method: "POST",
  delayMinMs: 0,
  delayMaxMs: 0,
  timeoutMs: 10_000,
  retries: { enabled: true, maxAttempts: 5, initialDelaySeconds: 60, multiplier: 5 },
};

export const newSecret = () => `whsec_${faker.string.alphanumeric(32)}`;
export const newControlKey = () => `ck_${faker.string.alphanumeric(24)}`;

export const defaultSignature = (): Signature => ({
  enabled: true,
  style: "TIMESTAMPED",
  header: "X-Mockup-Signature",
  secret: newSecret(),
});

/** What a new webhook sends until its content is set: the trigger's own event, wrapped. */
export function defaultContent(trigger: Trigger, resourcePath?: string): Content {
  const eventType =
    trigger.kind === "RESOURCE"
      ? `${(resourcePath ?? trigger.resourcePath).slice(1).replaceAll("/", ".")}.${trigger.events[0]?.toLowerCase() ?? "created"}`
      : trigger.kind === "STREAM"
        ? (trigger.eventType ?? "update")
        : trigger.kind === "SCHEDULE"
          ? "schedule.tick"
          : "manual.sent";
  return {
    eventType,
    envelope: "STANDARD",
    body: null,
    headers: {},
    variants: [],
    manualData: {},
  };
}

interface Sample {
  project: string;
  name: string;
  icon: string;
  url: string;
  status: StoredWebhook["status"];
  /** A stream's trigger names the stream; its id is looked up. */
  trigger: Trigger | { kind: "STREAM"; stream: string; eventType: string | null };
  content?: Partial<Content>;
  delivery?: Partial<Delivery>;
  signature?: Partial<Signature>;
  /** Deliveries an hour, and the share of them that fail. */
  perHour: number;
  failing: number;
  /** What the app answers when it fails; null for no answer in time. */
  failCode: number | null;
  /** Hours since it last sent, for paused ones. */
  idleHours?: number;
}

/** A body shaped like Stripe's events, written as a template, for the payments sample. */
const STRIPE_EVENT = `{
  "id": "{{event.id}}",
  "object": "event",
  "api_version": "2024-06-20",
  "created": {{event.timestamp}},
  "type": "{{event.type}}",
  "livemode": false,
  "data": {
    "object": {{data}}
  }
}`;

const SAMPLES: Sample[] = [
  {
    project: "Logística Express",
    name: "Avisar entregas",
    icon: "package",
    url: "http://localhost:3000/webhooks/entregas",
    status: "ACTIVE",
    trigger: { kind: "STREAM", stream: "Repartidores", eventType: "order.delivered" },
    perHour: 42,
    failing: 0.01,
    failCode: 502,
  },
  {
    project: "Logística Express",
    name: "Batería baja",
    icon: "bell",
    url: "http://localhost:3000/webhooks/alertas",
    status: "ACTIVE",
    trigger: { kind: "STREAM", stream: "Repartidores", eventType: "battery.low" },
    perHour: 3,
    failing: 0.18,
    failCode: 500,
  },
  {
    project: "Logística Express",
    name: "Resumen cada hora",
    icon: "chart",
    url: "http://localhost:8080/api/reportes/hora",
    status: "ACTIVE",
    trigger: { kind: "SCHEDULE", everySeconds: 3600 },
    content: { eventType: "report.hourly", envelope: "NONE" },
    signature: { enabled: false },
    perHour: 1,
    failing: 0,
    failCode: 500,
  },
  {
    project: "Logística Express",
    name: "Pago confirmado",
    icon: "payments",
    url: "https://staging.miapp.com/hooks/pagos",
    status: "PAUSED",
    trigger: { kind: "MANUAL" },
    content: {
      eventType: "payment_intent.succeeded",
      envelope: "CUSTOM",
      body: STRIPE_EVENT,
      manualData: {
        id: "pi_3QxK2mLp8vN4",
        object: "payment_intent",
        amount: 2500,
        currency: "usd",
        status: "succeeded",
        customer: "cus_Q8x2LmN4",
      },
      variants: [
        {
          id: "7d1d9a52-6c0e-4b8e-9f4c-2a7c1b9e0a11",
          name: "Pago rechazado",
          matchMode: "ALL",
          rules: [
            {
              id: "0b6c1f3e-2d4a-4c5b-8e7f-9a1b2c3d4e5f",
              key: "$.amount",
              operator: "REGEX",
              value: "99$",
            },
          ],
          eventType: "payment_intent.payment_failed",
          body: null,
        },
      ],
    },
    delivery: { delayMinMs: 1000, delayMaxMs: 3000 },
    signature: { style: "TIMESTAMPED", header: "Stripe-Signature" },
    perHour: 0,
    failing: 0,
    failCode: 400,
    idleHours: 30,
  },
  {
    project: "Bookstore",
    name: "Reseña a moderación",
    icon: "chat",
    url: "http://localhost:5000/moderacion",
    status: "ACTIVE",
    trigger: { kind: "RESOURCE", resourcePath: "/reviews", events: ["CREATED"] },
    perHour: 6,
    failing: 0.04,
    failCode: 503,
  },
  {
    project: "Bookstore",
    name: "Sincronizar catálogo",
    icon: "library",
    url: "http://localhost:5000/catalogo/sync",
    status: "ACTIVE",
    trigger: {
      kind: "RESOURCE",
      resourcePath: "/books",
      events: ["CREATED", "UPDATED", "DELETED"],
    },
    perHour: 14,
    failing: 0.4,
    failCode: null,
  },
  {
    project: "Pokédex",
    name: "Captura registrada",
    icon: "games",
    url: "http://localhost:3000/api/capturas",
    status: "ACTIVE",
    trigger: { kind: "RESOURCE", resourcePath: "/captures", events: ["CREATED"] },
    perHour: 20,
    failing: 0.02,
    failCode: 500,
  },
];

const SUCCESS_CODES = [200, 200, 200, 201, 202, 204];

/** The data an event of this trigger carries, from what the project has. */
export function dataOf(
  trigger: Trigger,
  projectId: string,
  streams: StoredStream[],
  resources: StoredResource[],
  manualData: Record<string, unknown> = {},
): Record<string, unknown> {
  switch (trigger.kind) {
    case "RESOURCE": {
      const resource = resources.find(
        (candidate) =>
          candidate.projectId === projectId && candidate.basePath === trigger.resourcePath,
      );
      return faker.helpers.arrayElement(resource?.records.length ? resource.records : [{}]);
    }
    case "STREAM": {
      const stream = streams.find((candidate) => candidate.id === trigger.streamId);
      if (!stream) return {};
      return stream.notices.length > 0 && trigger.eventType
        ? { ...stream.sample, [stream.typeField]: trigger.eventType }
        : stream.sample;
    }
    case "SCHEDULE": {
      return { everySeconds: trigger.everySeconds };
    }
    case "MANUAL": {
      break;
    }
  }
  return manualData;
}

/** The headers every delivery carries, and the signature when it is on. */
export function deliveryHeaders(
  webhook: Pick<StoredWebhook, "signature" | "content">,
  eventType: string,
  deliveryId: string,
  at: Date,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "MockupAPI-Webhooks/1.0",
    "X-Mockup-Event": eventType,
    "X-Mockup-Delivery": deliveryId,
    ...webhook.content.headers,
  };
  if (webhook.signature.enabled) {
    const stamp = Math.floor(at.getTime() / 1000);
    const digest = faker.string.hexadecimal({ length: 64, casing: "lower", prefix: "" });
    headers[webhook.signature.header] =
      webhook.signature.style === "PREFIXED"
        ? `sha256=${digest}`
        : webhook.signature.style === "PLAIN"
          ? digest
          : `t=${stamp},v1=${digest}`;
  }
  return headers;
}

/** A day of attempts for a webhook: most answered, some failed and retried with growing waits. */
function attemptsOf(
  webhook: StoredWebhook,
  sample: Sample,
  data: () => Record<string, unknown>,
  now: number,
): StoredWebhookDelivery[] {
  if (sample.perHour === 0 && !sample.idleHours) return [];
  const attempts: StoredWebhookDelivery[] = [];
  const { retries } = webhook.delivery;
  const spacing = sample.perHour > 0 ? HOUR / sample.perHour : HOUR;
  let at = sample.idleHours
    ? now - sample.idleHours * HOUR
    : now - faker.number.int({ min: 5, max: 90 }) * 1000;
  const events = sample.perHour > 0 ? SAMPLE_ATTEMPTS : 3;
  while (attempts.length < events) {
    const eventId = `evt_${faker.string.hexadecimal({ length: 16, casing: "lower", prefix: "" })}`;
    const eventAt = new Date(at);
    const eventData = data();
    const { type, body } = previewOf(webhook.content, {
      id: eventId,
      at: eventAt,
      data: eventData,
    });
    const fails = faker.number.float() < sample.failing;
    // A failing event takes some attempts, and maybe gets through in the end.
    // An event that is given up on used every attempt; one that got through, some of them.
    const gaveUp = fails && faker.datatype.boolean();
    const tries = !fails
      ? 1
      : gaveUp
        ? retries.maxAttempts
        : faker.number.int({ min: 2, max: retries.maxAttempts });
    let wait = retries.initialDelaySeconds * 1000;
    let attemptAt = eventAt.getTime();
    const chain: StoredWebhookDelivery[] = [];
    for (let attempt = 1; attempt <= tries; attempt++) {
      const last = attempt === tries;
      const ok = !fails || (last && !gaveUp);
      const statusCode = ok ? faker.helpers.arrayElement(SUCCESS_CODES) : sample.failCode;
      const id = faker.string.uuid();
      const attemptDate = new Date(attemptAt);
      chain.push({
        id,
        webhookId: webhook.id,
        eventId,
        eventType: type,
        at: attemptDate.toISOString(),
        attempt,
        maxAttempts: retries.enabled ? retries.maxAttempts : 1,
        statusCode,
        durationMs:
          statusCode === null
            ? webhook.delivery.timeoutMs
            : faker.number.int({ min: 35, max: 900 }),
        outcome: ok ? "OK" : last ? (attemptAt + wait > now ? "RETRYING" : "FAILED") : "FAILED",
        manual: false,
        chaos: null,
        request: {
          method: webhook.delivery.method,
          url: webhook.url,
          headers: deliveryHeaders(webhook, type, id, attemptDate),
          body,
        },
        response:
          statusCode === null
            ? null
            : {
                headers: { "Content-Type": "application/json" },
                body: ok
                  ? JSON.stringify({ received: true })
                  : JSON.stringify({ error: "Internal Server Error" }),
              },
        nextAttemptAt: null,
      });
      attemptAt += wait;
      wait *= retries.multiplier;
    }
    attempts.push(...chain);
    at -= spacing * faker.number.float({ min: 0.5, max: 1.5 });
  }
  return attempts.filter((attempt) => Date.parse(attempt.at) <= now);
}

/** Sample webhooks, with a day of deliveries behind each. */
export function webhookSeed(
  projects: StoredProject[],
  streams: StoredStream[],
  resources: StoredResource[],
): { webhooks: StoredWebhook[]; webhookDeliveries: StoredWebhookDelivery[] } {
  const now = Date.now();
  const hourStart = now - (now % HOUR);
  const webhooks: StoredWebhook[] = [];
  const webhookDeliveries: StoredWebhookDelivery[] = [];
  for (const [index, sample] of SAMPLES.entries()) {
    const project = projects.find((candidate) => candidate.name === sample.project);
    if (!project) continue;
    let trigger: Trigger;
    if ("stream" in sample.trigger) {
      const { stream: streamName, eventType } = sample.trigger;
      const stream = streams.find(
        (candidate) => candidate.projectId === project.id && candidate.name === streamName,
      );
      if (!stream) continue;
      trigger = { kind: "STREAM", streamId: stream.id, eventType };
    } else {
      trigger = sample.trigger;
    }
    faker.seed([4242, index]);
    const idle = sample.idleHours ?? 0;
    const recent = Array.from({ length: 24 }, (_, hour) => {
      const at = hourStart - (23 - hour) * HOUR;
      const quiet = idle > 0 && hour > 23 - idle;
      const sent = quiet
        ? 0
        : Math.max(0, Math.round(sample.perHour * faker.number.float({ min: 0.6, max: 1.4 })));
      const failed = Math.round(sent * sample.failing * faker.number.float({ min: 0, max: 2 }));
      return { at: new Date(at).toISOString(), ok: sent - Math.min(failed, sent), failed };
    });
    const startOfDay = new Date(now).setHours(0, 0, 0, 0);
    const deliveriesToday = recent
      .filter((bucket) => Date.parse(bucket.at) >= startOfDay)
      .reduce((sum, bucket) => sum + bucket.ok + bucket.failed, 0);
    const webhook: StoredWebhook = {
      id: faker.string.uuid(),
      projectId: project.id,
      name: sample.name,
      icon: sample.icon,
      url: sample.url,
      status: sample.status,
      trigger,
      deliveriesToday,
      recent,
      lastDelivery: null,
      updatedAt: new Date(now - faker.number.int({ min: 1, max: 9 }) * 24 * HOUR).toISOString(),
      content: { ...defaultContent(trigger), ...sample.content },
      delivery: { ...DEFAULT_DELIVERY, ...sample.delivery },
      signature: { ...defaultSignature(), ...sample.signature },
      chaos: NO_WEBHOOK_CHAOS,
      controlKey: newControlKey(),
    };
    const attempts = attemptsOf(
      webhook,
      sample,
      () => dataOf(trigger, project.id, streams, resources, webhook.content.manualData),
      now,
    );
    const latest = attempts.toSorted((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
    webhook.lastDelivery = latest
      ? { at: latest.at, statusCode: latest.statusCode, durationMs: latest.durationMs }
      : null;
    webhooks.push(webhook);
    webhookDeliveries.push(...attempts);
  }
  return { webhooks, webhookDeliveries };
}
