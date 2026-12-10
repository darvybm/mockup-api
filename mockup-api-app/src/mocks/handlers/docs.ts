import { http, HttpResponse } from "msw";

import { bodyOf, newEventId } from "@/features/webhooks/webhook-payload";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import { notFound, readJson, sessionUser, unauthorized } from "../http";
import type { StoredProject } from "../types";
import { ownedProject } from "./projects";

/*
 * A project's docs: its resources, endpoints, streams and webhooks as whoever calls the API needs
 * them, with examples and without secrets. They can be shared, read-only, through the public id.
 */

type Docs = Schemas["DocsResponse"];
type DocsAuth = Schemas["DocsAuth"];

/** Projects whose docs anyone with the link can read; kept apart from the project's settings. */
const SHARED_KEY = "mockupapi:docs-shared";

/** Ids of the projects whose docs are shared. */
export function sharedSet(): Set<string> {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(SHARED_KEY) ?? "[]");
    return new Set(Array.isArray(saved) ? saved.map(String) : []);
  } catch {
    return new Set();
  }
}

function setShared(projectId: string, shared: boolean) {
  const set = sharedSet();
  if (shared) set.add(projectId);
  else set.delete(projectId);
  globalThis.localStorage?.setItem(SHARED_KEY, JSON.stringify([...set]));
}

const authOf = (auth: { type: DocsAuth["type"]; apiKeyHeader: string | null }): DocsAuth => ({
  type: auth.type,
  apiKeyHeader: auth.type === "API_KEY" ? auth.apiKeyHeader : null,
});

/** The last body a webhook sent, or one made from its envelope when it has not sent any yet. */
function webhookSample(webhookId: string, envelope: Schemas["WebhookEnvelope"], type: string) {
  const last = db.state.webhookDeliveries.findLast((delivery) => delivery.webhookId === webhookId);
  if (last) {
    try {
      return JSON.parse(last.request.body) as unknown;
    } catch {
      return last.request.body;
    }
  }
  return bodyOf(envelope, { id: newEventId(), type, at: new Date(), data: {} });
}

function docsOf(project: StoredProject): Docs {
  const mine = <T extends { projectId: string }>(list: T[]) =>
    list.filter((item) => item.projectId === project.id);
  const projectAuth = authOf(project.auth);
  return {
    project: {
      name: project.name,
      description: project.description,
      publicId: project.publicId,
      auth: projectAuth,
      paginationStyle: project.settings.paginationStyle,
      responseEnvelope: project.settings.responseEnvelope,
      errorFormat: project.settings.errorFormat,
    },
    shared: sharedSet().has(project.id),
    resources: mine(db.state.resources)
      .toSorted((a, b) => a.basePath.localeCompare(b.basePath))
      .map((resource) => ({
        name: resource.name,
        icon: resource.icon,
        basePath: resource.basePath,
        idField: resource.idField,
        fields: resource.fields,
        operations: resource.operations,
        defaultPageSize: resource.defaultPageSize,
        maxPageSize: resource.maxPageSize,
        sample: resource.records[0] ?? null,
      })),
    endpoints: mine(db.state.endpoints)
      .filter((endpoint) => endpoint.enabled)
      .toSorted(
        (a, b) => a.pathTemplate.localeCompare(b.pathTemplate) || a.method.localeCompare(b.method),
      )
      .map((endpoint) => ({
        id: endpoint.id,
        name: endpoint.name,
        description: endpoint.description,
        method: endpoint.method,
        pathTemplate: endpoint.pathTemplate,
        auth:
          endpoint.authMode === "NONE"
            ? null
            : endpoint.authMode === "CUSTOM" && endpoint.auth
              ? authOf(endpoint.auth)
              : projectAuth.type === "NONE"
                ? null
                : projectAuth,
        responses: endpoint.responses,
      })),
    streams: mine(db.state.streams).map((stream) => ({
      id: stream.id,
      name: stream.name,
      icon: stream.icon,
      path: stream.path,
      channel: stream.channel,
      fields: stream.fields,
      sample: stream.sample,
      eventsPerMinute: stream.eventsPerMinute,
    })),
    webhooks: mine(db.state.webhooks).map((webhook) => ({
      name: webhook.name,
      icon: webhook.icon,
      trigger: webhook.trigger,
      eventType: webhook.content.eventType,
      method: webhook.delivery.method,
      signature: webhook.signature.enabled
        ? { header: webhook.signature.header, style: webhook.signature.style }
        : null,
      sample: webhookSample(webhook.id, webhook.content.envelope, webhook.content.eventType),
    })),
  };
}

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

export const docsHandlers = [
  http.get("/api/projects/:projectId/docs", ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    return HttpResponse.json(docsOf(project));
  }),

  http.put("/api/projects/:projectId/docs/sharing", async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<{ shared?: boolean }>(request);
    if (body instanceof Response) return body;
    setShared(project.id, body.shared === true);
    return HttpResponse.json({ shared: body.shared === true });
  }),

  // Read without signing in, only when the owner shared them.
  http.get("/api/public/docs/:publicId", ({ params }) => {
    const project = db.state.projects.find((candidate) => candidate.publicId === params.publicId);
    if (!project || !sharedSet().has(project.id)) return notFound("Docs");
    return HttpResponse.json(docsOf(project));
  }),
];
