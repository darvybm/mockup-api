import { http, HttpResponse } from "msw";

import {
  BASE_PATH,
  hasFieldErrors,
  type ResourceField,
} from "@/features/resources/resource-fields";
import {
  COUNT_SIGNAL,
  eventOfRecord,
  seriesOf,
  STREAM_TEMPLATES,
  type Signal,
} from "@/features/streams/stream-templates";
import {
  defaultRhythm,
  RATE_SCOPES,
  RHYTHM_MODES,
  rhythmProblems,
  totalPerMinute,
  type StreamRhythm,
} from "@/features/streams/stream-rhythm";
import {
  CHAOS_KINDS,
  chaosProblems,
  NO_CHAOS,
  type StreamChaos,
} from "@/features/streams/stream-chaos";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  conflict,
  newId,
  notFound,
  nowIso,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import type { StoredStream } from "../types";
import { generateRecords } from "../resource-data";
import { ownedProject } from "./projects";
import { idsIn } from "./resources";

const PATH = "/api/projects/:projectId/streams";
const STATUSES: readonly string[] = ["RUNNING", "PAUSED"] satisfies Schemas["StreamStatus"][];
const CHANNELS: readonly string[] = ["SSE", "WEBSOCKET"] satisfies Schemas["StreamChannel"][];
const MODES: readonly string[] = [
  "NEW",
  "CHANGES",
  "SAMPLE",
] satisfies Schemas["StreamResourceMode"][];
/** Up to 1000 events a second, and up to 1000 entities at once. */
const MAX_EVENTS_PER_MINUTE = 60_000;
const MAX_ENTITIES = 1000;
/** Values a new stream's chart starts with. */
const CHART_POINTS = 40;

type StreamRequest = Partial<Schemas["StreamRequest"]>;

const between = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

function context(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

/** What the list returns: the stored stream without its project and fields. */
function summaryOf({ projectId: _projectId, fields: _fields, ...stream }: StoredStream) {
  return { ...stream, totalPerMinute: totalOf(stream) };
}

/** What a stream's page gets: everything but its project. */
function detailOf({ projectId: _projectId, ...stream }: StoredStream) {
  return { ...stream, totalPerMinute: totalOf(stream) };
}

/** The whole stream's base rate: its rate times its entities when the rhythm is per entity. */
function totalOf(stream: Pick<StoredStream, "eventsPerMinute" | "rhythm" | "entityCount">) {
  return totalPerMinute(stream.eventsPerMinute, stream.rhythm, stream.entityCount);
}

/** One event made from a stream's fields; entities count up to the stream's. */
function eventOf(fields: ResourceField[], entityCount: number, projectId: string) {
  const [event = {}] = generateRecords(fields, 1, idsIn(projectId));
  for (const field of fields) {
    if (field.generator !== "stream.entity") continue;
    const number = 1 + Math.floor(Math.random() * Math.max(entityCount, 1));
    event[field.name] = `${String(field.args[0] ?? "item-")}${String(number).padStart(2, "0")}`;
  }
  return event;
}

const NUMERIC = new Set(["NUMBER", "INTEGER"]);

const isChaos = (value: unknown): value is StreamChaos => {
  if (typeof value !== "object" || value === null) return false;
  const chaos = value as Record<string, unknown>;
  return (
    Array.isArray(chaos.active) &&
    chaos.active.every((kind) => CHAOS_KINDS.some((known) => known === kind)) &&
    Object.keys(NO_CHAOS)
      .filter((key) => key !== "active")
      .every((key) => typeof chaos[key] === "number")
  );
};

const isRhythm = (value: unknown): value is StreamRhythm =>
  typeof value === "object" &&
  value !== null &&
  RHYTHM_MODES.some((mode) => mode === (value as { mode?: unknown }).mode) &&
  RATE_SCOPES.some((scope) => scope === (value as { scope?: unknown }).scope) &&
  [
    "minPerMinute",
    "maxPerMinute",
    "burstEverySeconds",
    "burstSeconds",
    "burstPerMinute",
    "peakHour",
    "peakFactor",
  ].every((key) => typeof (value as Record<string, unknown>)[key] === "number");
const arg = (field: ResourceField, index: number, fallback: number) => {
  const value = field.args[index];
  return typeof value === "number" ? value : fallback;
};

/** The shape of a chart following a field: its wave or walk, or a spread around a sample. */
function signalOf(field: ResourceField | undefined, sample: unknown): Signal {
  if (!field) return COUNT_SIGNAL;
  if (field.generator === "stream.wave") {
    return {
      base: arg(field, 0, 50),
      swing: arg(field, 1, 10),
      noise: arg(field, 2, 2),
      spikeEvery: arg(field, 3, 0) || undefined,
      spike: arg(field, 4, 0),
    };
  }
  if (field.generator === "stream.walk") {
    return {
      base: arg(field, 0, 100),
      swing: arg(field, 1, 2),
      noise: arg(field, 2, 1),
      walk: true,
    };
  }
  const base = typeof sample === "number" ? sample : 50;
  return {
    base,
    swing: Math.abs(base) * 0.1 || 5,
    noise: Math.abs(base) * 0.05 || 2,
    integer: field.type === "INTEGER",
  };
}

type StreamClient = Schemas["StreamClientResponse"];

/** Who is connected to each stream; made up the first time it is asked for, then kept. */
const connections = new Map<string, StreamClient[]>();

const AGENTS = [
  "python-requests/2.32",
  "node/22 ws/8.18",
  "Mozilla/5.0 (Windows NT 10.0) Chrome/131",
  "curl/8.11",
  "kafka-connect-sse/1.4",
  "Go-http-client/2.0",
];

function clientsOf(stream: StoredStream): StreamClient[] {
  const known = connections.get(stream.id);
  if (known && known.length === stream.clients) return known;
  const now = Date.now();
  const clients = Array.from({ length: stream.clients }, (_, index) => {
    const minutes = 3 + ((index * 37 + stream.path.length * 11) % 400);
    return {
      id: `c-${stream.id.slice(0, 4)}-${index + 1}`,
      address: `189.${(index * 53 + 17) % 255}.${(index * 29 + 101) % 255}.${(index * 71 + 7) % 255}`,
      agent: AGENTS[(index + stream.path.length) % AGENTS.length] ?? "curl/8.11",
      connectedAt: new Date(now - minutes * 60_000).toISOString(),
      eventsReceived: Math.round((minutes * stream.eventsPerMinute) / Math.max(1, index + 1)),
    };
  });
  connections.set(stream.id, clients);
  return clients;
}

export const streamHandlers = [
  http.get(`${PATH}/:id/clients`, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const stream = db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    return stream ? HttpResponse.json(clientsOf(stream)) : notFound("Stream");
  }),

  // Closes one client's connection; a real client would usually reconnect.
  http.delete(`${PATH}/:id/clients/:clientId`, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const stream = db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    if (!stream) return notFound("Stream");
    const clients = clientsOf(stream);
    const remaining = clients.filter((client) => client.id !== params.clientId);
    if (remaining.length === clients.length) return notFound("Client");
    connections.set(stream.id, remaining);
    stream.clients = remaining.length;
    db.commit();
    return new HttpResponse(null, { status: 204 });
  }),

  // Creates a stream from a template of its own fields or from one of the project's resources.
  http.post(PATH, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<StreamRequest>(request);
    if (body instanceof Response) return body;
    const resource =
      body.source === "RESOURCE"
        ? db.state.resources.find(
            (candidate) =>
              candidate.projectId === project.id && candidate.basePath === body.resourcePath,
          )
        : undefined;
    const template =
      body.source === "FIELDS" && body.template ? STREAM_TEMPLATES[body.template] : undefined;
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, 100)
      .check("path", typeof body.path === "string" && BASE_PATH.test(body.path), "must be a path")
      .check(
        "channel",
        typeof body.channel === "string" && CHANNELS.includes(body.channel),
        "must be SSE or WEBSOCKET",
      )
      .check(
        "status",
        typeof body.status === "string" && STATUSES.includes(body.status),
        "must be RUNNING or PAUSED",
      )
      .check(
        "eventsPerMinute",
        between(body.eventsPerMinute, 1, MAX_EVENTS_PER_MINUTE),
        `must be between 1 and ${MAX_EVENTS_PER_MINUTE}`,
      )
      .check(
        "entityCount",
        between(body.entityCount, 1, MAX_ENTITIES),
        `must be between 1 and ${MAX_ENTITIES}`,
      )
      .check("source", body.source !== "FIELDS" || template !== undefined, "needs a known template")
      .check(
        "source",
        body.source !== "RESOURCE" || resource !== undefined,
        "needs a resource of the project",
      )
      .check(
        "resourceMode",
        body.source !== "RESOURCE" ||
          (typeof body.resourceMode === "string" && MODES.includes(body.resourceMode)),
        "must be NEW, CHANGES or SAMPLE",
      )
      .check(
        "source",
        body.source === "FIELDS" || body.source === "RESOURCE",
        "must be FIELDS or RESOURCE",
      )
      .response();
    if (invalid) return invalid;
    if (
      db.state.streams.some(
        (stream) => stream.projectId === project.id && stream.path === body.path,
      )
    ) {
      return conflict(`A stream already answers at ${body.path}`);
    }
    const mode = body.resourceMode ?? "NEW";
    const now = nowIso();
    const stream: StoredStream = {
      id: newId(),
      projectId: project.id,
      name: (body.name ?? "").trim(),
      icon: body.icon ?? null,
      path: body.path ?? "",
      channel: body.channel ?? "SSE",
      status: body.status ?? "RUNNING",
      source: body.source ?? "FIELDS",
      resourcePath: resource ? resource.basePath : null,
      resourceMode: resource ? mode : null,
      eventsPerMinute: body.eventsPerMinute ?? 60,
      entityCount: resource ? 1 : (body.entityCount ?? 1),
      clients: 0,
      fields: template ? template.fields : [],
      rhythm: defaultRhythm(body.eventsPerMinute ?? 60),
      chaos: NO_CHAOS,
      chartField: template ? template.chartField : null,
      unit: template ? template.unit : null,
      recent: seriesOf(template ? template.signal : COUNT_SIGNAL, CHART_POINTS),
      sample: template ? template.sample : eventOfRecord(resource?.records[0] ?? {}, mode),
      eventsToday: 0,
      updatedAt: now,
    };
    db.state.streams.push(stream);
    db.commit();
    return HttpResponse.json(summaryOf(stream), { status: 201 });
  }),

  http.get(PATH, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const streams = db.state.streams.filter((stream) => stream.projectId === project.id);
    return HttpResponse.json(streams.map(summaryOf));
  }),

  // One event made from fields not saved yet, for the schema's example.
  http.post(`${PATH}/preview`, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["StreamPreviewRequest"]>>(request);
    if (body instanceof Response) return body;
    const fields = Array.isArray(body.fields) ? body.fields : [];
    return HttpResponse.json({ event: eventOf(fields, body.entityCount ?? 1, project.id) });
  }),

  http.get(`${PATH}/:id`, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const stream = db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    return stream ? HttpResponse.json(detailOf(stream)) : notFound("Stream");
  }),

  // Changes what a stream's events carry: its own fields or a resource's records.
  http.put(`${PATH}/:id`, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const stream = db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    if (!stream) return notFound("Stream");
    const body = await readJson<Partial<Schemas["StreamUpdateRequest"]>>(request);
    if (body instanceof Response) return body;
    const fields = Array.isArray(body.fields) ? body.fields : [];
    const resource =
      body.source === "RESOURCE"
        ? db.state.resources.find(
            (candidate) =>
              candidate.projectId === project.id && candidate.basePath === body.resourcePath,
          )
        : undefined;
    const charted = (body.source === "RESOURCE" ? (resource?.fields ?? []) : fields).find(
      (field) => field.name === body.chartField,
    );
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, 100)
      .check("path", typeof body.path === "string" && BASE_PATH.test(body.path), "must be a path")
      .check(
        "channel",
        typeof body.channel === "string" && CHANNELS.includes(body.channel),
        "must be SSE or WEBSOCKET",
      )
      .check(
        "entityCount",
        between(body.entityCount, 1, MAX_ENTITIES),
        `must be between 1 and ${MAX_ENTITIES}`,
      )
      .check(
        "source",
        body.source === "FIELDS" || body.source === "RESOURCE",
        "must be FIELDS or RESOURCE",
      )
      .check(
        "fields",
        body.source !== "FIELDS" || (fields.length > 0 && !hasFieldErrors(fields)),
        "needs at least one valid field",
      )
      .check(
        "resourcePath",
        body.source !== "RESOURCE" || resource !== undefined,
        "needs a resource of the project",
      )
      .check(
        "resourceMode",
        body.source !== "RESOURCE" ||
          (typeof body.resourceMode === "string" && MODES.includes(body.resourceMode)),
        "must be NEW, CHANGES or SAMPLE",
      )
      .check(
        "chartField",
        body.chartField == null || (charted !== undefined && NUMERIC.has(charted.type)),
        "must be a numeric field",
      )
      .check(
        "unit",
        body.unit == null || (typeof body.unit === "string" && body.unit.length <= 12),
        "must be up to 12 characters",
      )
      .check(
        "rhythm",
        isRhythm(body.rhythm) &&
          typeof body.eventsPerMinute === "number" &&
          rhythmProblems(body.eventsPerMinute, body.rhythm, body.entityCount ?? 1).size === 0,
        "must be a valid rhythm",
      )
      .check(
        "chaos",
        isChaos(body.chaos) && chaosProblems(body.chaos).size === 0,
        "must be valid chaos settings",
      )
      .response();
    if (invalid) return invalid;
    if (
      db.state.streams.some(
        (other) =>
          other.projectId === project.id && other.id !== stream.id && other.path === body.path,
      )
    ) {
      return conflict(`A stream already answers at ${body.path}`);
    }
    const chartChanged =
      stream.chartField !== (body.chartField ?? null) ||
      stream.source !== body.source ||
      JSON.stringify(stream.fields.find((field) => field.name === stream.chartField)) !==
        JSON.stringify(charted);
    stream.name = (body.name ?? stream.name).trim();
    stream.icon = body.icon ?? null;
    stream.path = body.path ?? stream.path;
    stream.channel = body.channel ?? stream.channel;
    stream.entityCount = resource ? 1 : (body.entityCount ?? stream.entityCount);
    stream.source = body.source ?? "FIELDS";
    stream.fields = fields;
    stream.resourcePath = resource ? resource.basePath : null;
    stream.resourceMode = resource ? (body.resourceMode ?? "NEW") : null;
    stream.chartField = charted ? charted.name : null;
    stream.unit = body.unit?.trim() || null;
    stream.rhythm = isRhythm(body.rhythm) ? body.rhythm : stream.rhythm;
    stream.chaos = isChaos(body.chaos) ? body.chaos : stream.chaos;
    stream.eventsPerMinute = body.eventsPerMinute ?? stream.eventsPerMinute;
    stream.sample = resource
      ? eventOfRecord(resource.records[0] ?? {}, stream.resourceMode ?? "NEW")
      : eventOf(fields, stream.entityCount, project.id);
    if (chartChanged) {
      stream.recent = seriesOf(
        signalOf(charted, charted ? stream.sample[charted.name] : undefined),
        CHART_POINTS,
      );
    }
    stream.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(detailOf(stream));
  }),

  // Deletes a stream; its clients are disconnected.
  http.delete(`${PATH}/:id`, ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const index = db.state.streams.findIndex(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    if (index < 0) return notFound("Stream");
    connections.delete(String(params.id));
    db.state.streams.splice(index, 1);
    db.commit();
    return new HttpResponse(null, { status: 204 });
  }),

  // Starts or pauses a stream. A paused stream keeps its clients connected, without events.
  http.patch(`${PATH}/:id`, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const stream = db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    );
    if (!stream) return notFound("Stream");
    const body = await readJson<Partial<Schemas["StreamStatusRequest"]>>(request);
    if (body instanceof Response) return body;
    const invalid = new Validator()
      .check(
        "status",
        typeof body.status === "string" && STATUSES.includes(body.status),
        "must be RUNNING or PAUSED",
      )
      .response();
    if (invalid || !body.status) return invalid;
    stream.status = body.status;
    stream.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(summaryOf(stream));
  }),
];
