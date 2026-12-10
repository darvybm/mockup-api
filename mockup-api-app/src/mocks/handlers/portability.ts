// Pieces are applied one by one on purpose: a stream needs its connection, a scenario its pieces.
// oxlint-disable no-await-in-loop
import { http, HttpResponse } from "msw";

import { connectorOf, FIELDS } from "@/features/connectors/catalog";
import {
  DOCUMENT_VERSION,
  fileNameOf,
  keyOf,
  parseDocument,
  PIECE_ORDER,
  piecesOf,
  refOf,
  serializeDocument,
  type ConnectionSpec,
  type EndpointSpec,
  type PortableDocument,
  type PortableItem,
  type PortableKind,
  type PortableTrigger,
  type ProjectSpec,
  type ResourceSpec,
  type ScenarioSpec,
  type StreamSpec,
  type WebhookSpec,
} from "@/features/portability/document";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import { notFound, problem, readJson, sessionUser, unauthorized, Validator } from "../http";
import type {
  Endpoint,
  StoredConnection,
  StoredProject,
  StoredResource,
  StoredScenario,
  StoredStream,
  StoredWebhook,
} from "../types";
import { ownedProject } from "./projects";

type ResourceField = Schemas["ResourceFieldDto"];
type Warning = Schemas["PortableWarning"];
type ImportAction = Schemas["ImportAction"];
type ImportItem = Schemas["ImportItem"];

/*
 * Export and import of MockupAPI documents (see features/portability/document.ts). Export reads the
 * project as the server keeps it. Import goes through the same requests the screens make, piece by
 * piece, so every rule that applies when creating something by hand applies here too.
 */

const ACTIONS: ReadonlySet<string> = new Set(["CREATE", "COPY", "REPLACE", "SKIP"]);
const SETTINGS_KEY = "project:settings";

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

const of = <T extends { projectId: string }>(list: T[], projectId: string) =>
  list.filter((item) => item.projectId === projectId);

/** Leaves out keys whose value is null, so a document does not spell out every default. */
const withoutNulls = (value: object) =>
  Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== null));

// ---------------------------------------------------------------------------------------------
// Export

function resourceItem(resource: StoredResource, records: boolean): PortableItem {
  const spec: ResourceSpec = {
    name: resource.name,
    icon: resource.icon,
    basePath: resource.basePath,
    idField: resource.idField,
    fields: resource.fields,
    operations: resource.operations,
    defaultPageSize: resource.defaultPageSize,
    maxPageSize: resource.maxPageSize,
    delayMs: resource.delayMs,
  };
  return records
    ? { kind: "resource", spec, records: resource.records }
    : { kind: "resource", spec };
}

function endpointItem(endpoint: Endpoint, warnings: Warning[]): PortableItem {
  const { auth } = endpoint;
  if (endpoint.authMode === "CUSTOM" && auth && auth.type !== "NONE") {
    warnings.push({
      code: "AUTH_REMOVED",
      item: `endpoint:${endpoint.method} ${endpoint.pathTemplate}`,
      detail: auth.type,
    });
  }
  const spec: EndpointSpec = {
    name: endpoint.name,
    ...(endpoint.description ? { description: endpoint.description } : {}),
    method: endpoint.method,
    pathTemplate: endpoint.pathTemplate,
    enabled: endpoint.enabled,
    ...(endpoint.expiresAt ? { expiresAt: endpoint.expiresAt } : {}),
    authMode: endpoint.authMode,
    auth: auth
      ? {
          type: auth.type,
          ...(auth.apiKeyHeader ? { apiKeyHeader: auth.apiKeyHeader } : {}),
          ...(auth.basicUsername ? { basicUsername: auth.basicUsername } : {}),
        }
      : null,
    responses: endpoint.responses.map(({ id: _id, rules, body, ...response }) => ({
      ...response,
      ...(body === null ? {} : { body }),
      rules: rules.map(({ id: _ruleId, value, ...rule }) => ({
        ...rule,
        ...(value === null ? {} : { value }),
      })),
    })),
  };
  return { kind: "endpoint", spec };
}

function streamItem(stream: StoredStream, warnings: Warning[]): PortableItem {
  const replaying = stream.source === "REPLAY";
  if (replaying) {
    warnings.push({ code: "REPLAY_DROPPED", item: `stream:${stream.path}`, detail: null });
  }
  const connections = new Map(db.state.connections.map((c) => [c.id, c.name]));
  const spec: StreamSpec = {
    name: stream.name,
    icon: stream.icon,
    path: stream.path,
    channel: stream.channel,
    status: stream.status,
    // A file played back stays behind: the stream keeps its own fields instead.
    source: replaying ? "FIELDS" : stream.source,
    resourcePath: stream.resourcePath,
    resourceMode: stream.resourceMode,
    replay: null,
    entityCount: stream.entityCount,
    eventsPerMinute: stream.eventsPerMinute,
    emitter: stream.emitter,
    fields: stream.fields,
    fieldStates: stream.fieldStates,
    notices: stream.notices,
    typeField: stream.typeField,
    eventName: stream.eventName,
    chartField: stream.chartField,
    unit: stream.unit,
    rhythm: stream.rhythm,
    chaos: stream.chaos,
    seed: stream.seed,
    destinations: db.state.destinations
      .filter((destination) => destination.streamId === stream.id)
      .map(({ connectionId, ...destination }) => ({
        connection: connections.get(connectionId) ?? "",
        enabled: destination.enabled,
        target: destination.target,
        format: destination.format,
        partitionKey: destination.partitionKey,
        batchSize: destination.batchSize,
        batchIntervalMs: destination.batchIntervalMs,
        compression: destination.compression,
        applyChaos: destination.applyChaos,
      })),
  };
  return { kind: "stream", spec };
}

function webhookItem(webhook: StoredWebhook): PortableItem {
  const { trigger } = webhook;
  const portable: PortableTrigger =
    trigger.kind === "STREAM"
      ? {
          kind: "STREAM",
          streamPath: db.state.streams.find((s) => s.id === trigger.streamId)?.path ?? "",
          eventType: trigger.eventType,
        }
      : trigger;
  const { secret: _secret, ...signature } = webhook.signature;
  const spec: WebhookSpec = {
    name: webhook.name,
    icon: webhook.icon,
    url: webhook.url,
    status: webhook.status,
    trigger: portable,
    content: webhook.content,
    delivery: webhook.delivery,
    signature,
    chaos: webhook.chaos,
  };
  return { kind: "webhook", spec };
}

function scenarioItem(scenario: StoredScenario, warnings: Warning[]): PortableItem {
  if (scenario.data?.source === "SNAPSHOT") {
    warnings.push({ code: "SNAPSHOT_DROPPED", item: `scenario:${scenario.slug}`, detail: null });
  }
  const endpoints = new Map(db.state.endpoints.map((e) => [e.id, e]));
  const streams = new Map(db.state.streams.map((s) => [s.id, s.path]));
  const webhooks = new Map(db.state.webhooks.map((w) => [w.id, w.name]));
  const data = scenario.data;
  const spec: ScenarioSpec = {
    name: scenario.name,
    slug: scenario.slug,
    data:
      data && data.source !== "SNAPSHOT"
        ? { source: data.source, template: data.template ?? null }
        : null,
    network: scenario.network,
    auth: scenario.auth,
    endpoints: scenario.endpoints.flatMap((override) => {
      const endpoint = endpoints.get(override.endpointId);
      const response = endpoint?.responses.find((r) => r.id === override.responseId);
      return endpoint && response
        ? [{ endpoint: `${endpoint.method} ${endpoint.pathTemplate}`, response: response.name }]
        : [];
    }),
    streams: scenario.streams.map(({ streamId, ...override }) => ({
      streamPath: streams.get(streamId) ?? "",
      ...override,
    })),
    webhooks: scenario.webhooks.map(({ webhookId, ...override }) => ({
      webhook: webhooks.get(webhookId) ?? "",
      ...override,
    })),
  };
  return { kind: "scenario", spec };
}

function connectionItem(connection: StoredConnection, warnings: Warning[]): PortableItem {
  if (connection.secretsSet.length > 0) {
    warnings.push({ code: "SECRETS_REMOVED", item: `connection:${connection.name}`, detail: null });
  }
  const spec: ConnectionSpec = {
    name: connection.name,
    kind: connection.kind,
    settings: connection.settings,
  };
  return { kind: "connection", spec };
}

/** Every piece of a project, in the order they are created. */
function projectItems(project: StoredProject, records: boolean, warnings: Warning[]) {
  return [
    ...of(db.state.connections, project.id).map((c) => connectionItem(c, warnings)),
    ...of(db.state.resources, project.id).map((r) => resourceItem(r, records)),
    ...of(db.state.endpoints, project.id).map((e) => endpointItem(e, warnings)),
    ...of(db.state.streams, project.id).map((s) => streamItem(s, warnings)),
    ...of(db.state.webhooks, project.id).map(webhookItem),
    ...of(db.state.scenarios, project.id).map((s) => scenarioItem(s, warnings)),
  ];
}

function projectSpec(project: StoredProject, warnings: Warning[]): ProjectSpec {
  if (project.auth.type !== "NONE") {
    warnings.push({ code: "AUTH_REMOVED", item: "project", detail: project.auth.type });
  }
  const { settings } = project;
  return {
    name: project.name,
    ...withoutNulls({ description: project.description, color: project.color, icon: project.icon }),
    settings: {
      paginationStyle: settings.paginationStyle,
      responseEnvelope: settings.responseEnvelope,
      namingConvention: settings.namingConvention,
      errorFormat: settings.errorFormat,
      corsEnabled: settings.corsEnabled,
      allowedOrigins: settings.allowedOrigins,
      defaultDelayMs: settings.defaultDelayMs,
    },
  };
}

/** One piece by its kind and id, with the name its file is called after. */
function pieceById(
  project: StoredProject,
  kind: PortableKind,
  id: string,
  records: boolean,
  warnings: Warning[],
): { item: PortableItem; name: string } | null {
  const find = <T extends { projectId: string; id: string }>(list: T[]) =>
    list.find((entry) => entry.projectId === project.id && entry.id === id);
  switch (kind) {
    case "resource": {
      const found = find(db.state.resources);
      return found ? { item: resourceItem(found, records), name: found.name } : null;
    }
    case "endpoint": {
      const found = find(db.state.endpoints);
      return found ? { item: endpointItem(found, warnings), name: found.name } : null;
    }
    case "stream": {
      const found = find(db.state.streams);
      return found ? { item: streamItem(found, warnings), name: found.name } : null;
    }
    case "webhook": {
      const found = find(db.state.webhooks);
      return found ? { item: webhookItem(found), name: found.name } : null;
    }
    case "scenario": {
      const found = find(db.state.scenarios);
      return found ? { item: scenarioItem(found, warnings), name: found.name } : null;
    }
    case "connection": {
      const found = find(db.state.connections);
      return found ? { item: connectionItem(found, warnings), name: found.name } : null;
    }
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Import

/** Calls the mock API as the screens do, so its rules apply; a failure carries its reason. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const origin = globalThis.location?.origin ?? "http://localhost";
  const response = await fetch(new URL(path, origin), {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the mock's own problem body
    const failure = (await response.json().catch(() => null)) as {
      detail?: string;
      errors?: { field: string; message: string }[];
    } | null;
    const fields = failure?.errors?.map((error) => `${error.field}: ${error.message}`).join("; ");
    throw new Error(fields || failure?.detail || `HTTP ${response.status}`);
  }
  // A body-less answer has nothing to read.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return (response.status === 204 ? undefined : await response.json()) as T;
}

/** What exists in the project, by kind and ref, with its id. */
function existing(projectId: string) {
  const refs = new Map<string, string>();
  for (const r of of(db.state.resources, projectId)) refs.set(`resource:${r.basePath}`, r.id);
  for (const e of of(db.state.endpoints, projectId))
    refs.set(`endpoint:${e.method} ${e.pathTemplate}`, e.id);
  for (const s of of(db.state.streams, projectId)) refs.set(`stream:${s.path}`, s.id);
  for (const w of of(db.state.webhooks, projectId)) refs.set(`webhook:${w.name}`, w.id);
  for (const s of of(db.state.scenarios, projectId)) refs.set(`scenario:${s.slug}`, s.id);
  for (const c of of(db.state.connections, projectId)) refs.set(`connection:${c.name}`, c.id);
  return refs;
}

/** A ref no piece uses yet: "/orders" gives "/orders-2", a name "Pagos" gives "Pagos (2)". */
function freeRef(kind: string, ref: string, taken: Set<string>) {
  const variant = (n: number) => {
    if (kind === "webhook" || kind === "connection") return `${ref} (${n})`;
    if (kind === "scenario") return `${ref}-${n}`;
    // Paths: the first segment gets the number, so "/pokemon/{id}" gives "/pokemon-2/{id}".
    const [method, path] = kind === "endpoint" ? ref.split(" ", 2) : [null, ref];
    const segments = (path ?? "").split("/");
    segments[1] = `${segments[1] ?? ""}-${n}`;
    return method ? `${method} ${segments.join("/")}` : segments.join("/");
  };
  let n = 2;
  while (taken.has(`${kind}:${variant(n)}`)) n += 1;
  return variant(n);
}

interface Planned {
  item: PortableItem;
  key: string;
  ref: string;
  conflict: boolean;
  existingId: string | null;
  action: ImportAction;
  finalRef: string | null;
  error: string | null;
}

/** What importing would do with each piece: create, copy or replace, or leave it out. */
function plan(projectId: string, items: PortableItem[], actions: Record<string, ImportAction>) {
  const refs = existing(projectId);
  const ordered = PIECE_ORDER.flatMap((kind) => items.filter((item) => item.kind === kind));
  return ordered.map((item): Planned => {
    const key = keyOf(item);
    const existingId = refs.get(key) ?? null;
    const asked = actions[key];
    const action: ImportAction = existingId
      ? asked && asked !== "CREATE"
        ? asked
        : "COPY"
      : asked === "SKIP"
        ? "SKIP"
        : "CREATE";
    return {
      item,
      key,
      ref: refOf(item),
      conflict: existingId !== null,
      existingId,
      action,
      finalRef: null,
      error: null,
    };
  });
}

const nameOf = (item: PortableItem) => item.spec.name;

/** Renames along the import: a piece copied under another ref, so others point to the copy. */
interface Renames {
  resource: Map<string, string>;
  stream: Map<string, string>;
  webhook: Map<string, string>;
  connection: Map<string, string>;
  endpoint: Map<string, string>;
}

const renamed = (map: Map<string, string>, ref: string) => map.get(ref) ?? ref;

function retargetFields(fields: ResourceField[], renames: Renames): ResourceField[] {
  return fields.map((field) => ({
    ...field,
    references: field.references ? renamed(renames.resource, field.references) : null,
    ...(field.fields ? { fields: retargetFields(field.fields, renames) } : {}),
    ...(field.items ? { items: retargetFields([field.items], renames)[0] } : {}),
  }));
}

async function applyConnection(base: string, planned: Planned, spec: ConnectionSpec, name: string) {
  const body = { name, kind: spec.kind, settings: spec.settings, secrets: {} };
  if (planned.action === "REPLACE" && planned.existingId) {
    await call("PUT", `${base}/connections/${planned.existingId}`, body);
  } else {
    await call("POST", `${base}/connections`, body);
  }
}

async function applyResource(
  base: string,
  planned: Planned,
  item: Extract<PortableItem, { kind: "resource" }>,
  basePath: string,
  renames: Renames,
) {
  const spec = { ...item.spec, basePath, fields: retargetFields(item.spec.fields, renames) };
  if (planned.action === "REPLACE" && planned.existingId) {
    await call("PUT", `${base}/resources/${planned.existingId}`, spec);
    if (item.records) {
      await call("PUT", `${base}/resources/${planned.existingId}/records`, item.records);
    }
  } else {
    await call(
      "POST",
      `${base}/resources`,
      item.records ? { ...spec, records: item.records } : spec,
    );
  }
}

async function applyEndpoint(base: string, planned: Planned, spec: EndpointSpec, path: string) {
  const body = { ...spec, pathTemplate: path };
  if (planned.action === "REPLACE" && planned.existingId) {
    await call("PUT", `${base}/endpoints/${planned.existingId}`, body);
  } else {
    await call("POST", `${base}/endpoints`, body);
  }
}

async function applyStream(
  base: string,
  projectId: string,
  planned: Planned,
  spec: StreamSpec,
  path: string,
  renames: Renames,
  warnings: Warning[],
) {
  const { status, destinations, ...update } = spec;
  const resourcePath = update.resourcePath ? renamed(renames.resource, update.resourcePath) : null;
  const body = {
    ...update,
    path,
    resourcePath,
    source: update.source === "REPLAY" ? "FIELDS" : update.source,
    replay: null,
  };
  let id = planned.existingId;
  if (planned.action === "REPLACE" && id) {
    await call("PUT", `${base}/streams/${id}`, body);
    await call("PATCH", `${base}/streams/${id}`, { status });
    const old = db.state.destinations.filter((destination) => destination.streamId === id);
    for (const destination of old) {
      await call("DELETE", `${base}/streams/${id}/destinations/${destination.id}`);
    }
  } else {
    const created = await call<{ id: string }>("POST", `${base}/streams`, {
      name: update.name,
      icon: update.icon,
      path,
      channel: update.channel,
      status,
      source: body.source,
      // The fields come right after, with the update.
      template: body.source === "FIELDS" ? "BLANK" : null,
      resourcePath,
      resourceMode: update.resourceMode,
      eventsPerMinute: update.eventsPerMinute,
      entityCount: update.entityCount,
    });
    id = created.id;
    await call("PUT", `${base}/streams/${id}`, body);
  }
  for (const destination of destinations) {
    const connectionName = renamed(renames.connection, destination.connection);
    const connection = of(db.state.connections, projectId).find((c) => c.name === connectionName);
    if (!connection) {
      warnings.push({
        code: "MISSING_REFERENCE",
        item: `stream:${path}`,
        detail: `connection:${connectionName}`,
      });
      continue;
    }
    const { connection: _name, ...rest } = destination;
    await call("POST", `${base}/streams/${id}/destinations`, {
      ...rest,
      connectionId: connection.id,
    });
  }
}

function resolveTrigger(projectId: string, trigger: PortableTrigger, renames: Renames) {
  if (trigger.kind === "STREAM") {
    const path = renamed(renames.stream, trigger.streamPath);
    const stream = of(db.state.streams, projectId).find((s) => s.path === path);
    if (!stream) throw new Error(`stream ${path} not found`);
    return { kind: "STREAM" as const, streamId: stream.id, eventType: trigger.eventType };
  }
  if (trigger.kind === "RESOURCE") {
    return { ...trigger, resourcePath: renamed(renames.resource, trigger.resourcePath) };
  }
  return trigger;
}

async function applyWebhook(
  base: string,
  projectId: string,
  planned: Planned,
  spec: WebhookSpec,
  name: string,
  renames: Renames,
) {
  const trigger = resolveTrigger(projectId, spec.trigger, renames);
  let id = planned.existingId;
  if (!(planned.action === "REPLACE" && id)) {
    const created = await call<{ id: string }>("POST", `${base}/webhooks`, {
      name,
      icon: spec.icon,
      url: spec.url,
      trigger,
      status: spec.status,
    });
    id = created.id;
  }
  // The secret stays the project's own: a new one for a new webhook, the old one on replace.
  const current = await call<StoredWebhook>("GET", `${base}/webhooks/${id}`);
  await call("PUT", `${base}/webhooks/${id}`, {
    name,
    icon: spec.icon,
    url: spec.url,
    trigger,
    content: spec.content,
    delivery: spec.delivery,
    signature: { ...spec.signature, secret: current.signature.secret },
    chaos: spec.chaos,
  });
  if (current.status !== spec.status) {
    await call("PATCH", `${base}/webhooks/${id}`, { status: spec.status });
  }
}

async function applyScenario(
  base: string,
  projectId: string,
  planned: Planned,
  spec: ScenarioSpec,
  slug: string,
  renames: Renames,
  warnings: Warning[],
) {
  const missing = (detail: string) =>
    warnings.push({ code: "MISSING_REFERENCE", item: `scenario:${slug}`, detail });
  const endpoints = spec.endpoints.flatMap(({ endpoint: ref, response }) => {
    const target = renamed(renames.endpoint, ref);
    const found = of(db.state.endpoints, projectId).find(
      (e) => `${e.method} ${e.pathTemplate}` === target,
    );
    const answer = found?.responses.find((r) => r.name === response);
    if (!found || !answer) {
      missing(`endpoint:${target}`);
      return [];
    }
    return [{ endpointId: found.id, responseId: answer.id }];
  });
  const streams = spec.streams.flatMap(({ streamPath, ...override }) => {
    const path = renamed(renames.stream, streamPath);
    const found = of(db.state.streams, projectId).find((s) => s.path === path);
    if (!found) {
      missing(`stream:${path}`);
      return [];
    }
    return [{ ...override, streamId: found.id }];
  });
  const webhooks = spec.webhooks.flatMap(({ webhook, ...override }) => {
    const name = renamed(renames.webhook, webhook);
    const found = of(db.state.webhooks, projectId).find((w) => w.name === name);
    if (!found) {
      missing(`webhook:${name}`);
      return [];
    }
    return [{ ...override, webhookId: found.id }];
  });
  let id = planned.existingId;
  if (!(planned.action === "REPLACE" && id)) {
    const created = await call<{ id: string }>("POST", `${base}/scenarios`, {
      name: spec.name,
      slug,
      preset: null,
    });
    id = created.id;
  }
  await call("PUT", `${base}/scenarios/${id}`, {
    name: spec.name,
    slug,
    data: spec.data,
    network: spec.network,
    auth: spec.auth,
    endpoints,
    streams,
    webhooks,
  });
}

/** Creates, copies or replaces each piece in order; a piece that fails does not stop the rest. */
async function apply(projectId: string, planned: Planned[], warnings: Warning[]) {
  const base = `/api/projects/${projectId}`;
  const taken = new Set(existing(projectId).keys());
  const renames: Renames = {
    resource: new Map(),
    stream: new Map(),
    webhook: new Map(),
    connection: new Map(),
    endpoint: new Map(),
  };
  for (const piece of planned) {
    const { item } = piece;
    if (piece.action === "SKIP") continue;
    const ref = piece.action === "COPY" ? freeRef(item.kind, piece.ref, taken) : piece.ref;
    try {
      switch (item.kind) {
        case "connection":
          await applyConnection(base, piece, item.spec, ref);
          if (FIELDS && connectorOf(item.spec.kind)?.fields.some((field) => FIELDS[field].secret)) {
            warnings.push({ code: "SECRETS_REMOVED", item: `connection:${ref}`, detail: null });
          }
          break;
        case "resource":
          await applyResource(base, piece, item, ref, renames);
          break;
        case "endpoint":
          await applyEndpoint(base, piece, item.spec, ref.slice(ref.indexOf(" ") + 1));
          break;
        case "stream":
          await applyStream(base, projectId, piece, item.spec, ref, renames, warnings);
          break;
        case "webhook":
          await applyWebhook(base, projectId, piece, item.spec, ref, renames);
          break;
        case "scenario":
          await applyScenario(base, projectId, piece, item.spec, ref, renames, warnings);
          break;
      }
      if (piece.action === "COPY") {
        if (item.kind !== "scenario") renames[item.kind].set(piece.ref, ref);
      }
      taken.add(`${item.kind}:${ref}`);
      piece.finalRef = ref;
    } catch (error) {
      piece.error = error instanceof Error ? error.message : String(error);
    }
  }
}

const toItem = (piece: Planned): ImportItem => ({
  key: piece.key,
  kind: piece.item.kind,
  name: nameOf(piece.item),
  ref: piece.ref,
  conflict: piece.conflict,
  action: piece.action,
  finalRef: piece.finalRef,
  error: piece.error,
});

/** The body of an import, checked, with the document read from it. */
async function importBody(request: Request) {
  const body = await readJson<Partial<Schemas["ImportRequest"]>>(request);
  if (body instanceof Response) return body;
  const invalid = new Validator()
    .required("content", body.content)
    .check(
      "actions",
      Object.values(body.actions ?? {}).every((action) => ACTIONS.has(action)),
      "must be CREATE, COPY, REPLACE or SKIP",
    )
    .response();
  if (invalid) return invalid;
  const parsed = parseDocument(body.content ?? "");
  if (!parsed.ok) {
    return problem(
      400,
      "invalid-document",
      "Invalid document",
      "The content is not a MockupAPI document",
      parsed.issues.map((issue) => ({ field: issue.path || "document", message: issue.message })),
    );
  }
  return { body, parsed };
}

/** The project's settings as one more piece: replaced or left as they are, never copied. */
function settingsItem(document: PortableDocument, action: ImportAction | undefined, done: boolean) {
  if (document.kind !== "project") return [];
  const chosen = action === "REPLACE" ? "REPLACE" : "SKIP";
  return [
    {
      key: SETTINGS_KEY,
      kind: "project" as const,
      name: document.spec.name,
      ref: document.spec.name,
      conflict: true,
      action: chosen,
      finalRef: done && chosen === "REPLACE" ? document.spec.name : null,
      error: null,
    },
  ];
}

export const portabilityHandlers = [
  http.post("/api/projects/:projectId/export", async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["ExportRequest"]>>(request);
    if (body instanceof Response) return body;
    const format = body.format === "YAML" ? "YAML" : "JSON";
    const records = body.records ?? true;
    const warnings: Warning[] = [];
    let document: PortableDocument;
    let name: string;
    if (!body.items) {
      document = {
        mockupapi: DOCUMENT_VERSION,
        kind: "project",
        spec: projectSpec(project, warnings),
        items: projectItems(project, records, warnings),
      };
      name = project.name;
    } else {
      const found = body.items.map((entry) =>
        pieceById(project, entry.kind, entry.id, records, warnings),
      );
      const pieces = found.filter((piece) => piece !== null);
      if (pieces.length === 0 || pieces.length !== found.length) return notFound("Piece");
      const [first] = pieces;
      if (pieces.length === 1 && first) {
        document = { mockupapi: DOCUMENT_VERSION, ...first.item };
        name = first.name;
      } else {
        document = {
          mockupapi: DOCUMENT_VERSION,
          kind: "project",
          spec: projectSpec(project, warnings),
          items: pieces.map((piece) => piece.item),
        };
        name = project.name;
      }
    }
    return HttpResponse.json({
      filename: fileNameOf(name, format),
      content: serializeDocument(document, format),
      warnings,
    });
  }),

  http.post("/api/projects/import", async ({ request }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const read = await importBody(request);
    if (read instanceof Response) return read;
    const { body, parsed } = read;
    const { document } = parsed;
    const pieces = piecesOf(document);
    const projectName = document.kind === "project" ? document.spec.name : nameOf(document);
    if (body.preview) {
      // Into a new project nothing is in the way: every piece is created.
      const items = PIECE_ORDER.flatMap((kind) => pieces.filter((item) => item.kind === kind)).map(
        (item): ImportItem => ({
          key: keyOf(item),
          kind: item.kind,
          name: nameOf(item),
          ref: refOf(item),
          conflict: false,
          action: body.actions?.[keyOf(item)] === "SKIP" ? "SKIP" : "CREATE",
          finalRef: null,
          error: null,
        }),
      );
      return HttpResponse.json({
        format: parsed.format,
        projectName,
        items,
        warnings: [],
        projectId: null,
      });
    }
    const spec = document.kind === "project" ? document.spec : null;
    // A name the user has not used yet: "Pokédex" gives "Pokédex (2)".
    const names = new Set(
      db.state.projects.filter((p) => p.ownerId === user.id).map((p) => p.name.toLowerCase()),
    );
    let finalName = projectName;
    for (let n = 2; names.has(finalName.toLowerCase()); n += 1) finalName = `${projectName} (${n})`;
    const created = await call<{ id: string }>("POST", "/api/projects", {
      name: finalName,
      ...(spec
        ? withoutNulls({
            description: spec.description ?? null,
            color: spec.color ?? null,
            icon: spec.icon ?? null,
          })
        : {}),
    });
    if (spec) await call("PUT", `/api/projects/${created.id}/settings`, spec.settings);
    const warnings: Warning[] = [];
    const planned = plan(created.id, pieces, body.actions ?? {});
    await apply(created.id, planned, warnings);
    return HttpResponse.json({
      format: parsed.format,
      projectName: finalName,
      items: planned.map(toItem),
      warnings,
      projectId: created.id,
    });
  }),

  http.post("/api/projects/:projectId/import", async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const read = await importBody(request);
    if (read instanceof Response) return read;
    const { body, parsed } = read;
    const { document } = parsed;
    const actions = body.actions ?? {};
    const planned = plan(project.id, piecesOf(document), actions);
    const warnings: Warning[] = [];
    if (!body.preview) {
      const settings = actions[SETTINGS_KEY];
      if (document.kind === "project" && settings === "REPLACE") {
        await call("PUT", `/api/projects/${project.id}/settings`, document.spec.settings);
      }
      await apply(project.id, planned, warnings);
    }
    return HttpResponse.json({
      format: parsed.format,
      projectName: document.kind === "project" ? document.spec.name : null,
      items: [
        ...settingsItem(document, actions[SETTINGS_KEY], !body.preview),
        ...planned.map(toItem),
      ],
      warnings,
      projectId: null,
    });
  }),
];
