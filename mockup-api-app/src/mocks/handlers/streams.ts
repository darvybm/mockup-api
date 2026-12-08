import { http, HttpResponse } from "msw";

import { BASE_PATH } from "@/features/resources/resource-fields";
import {
  COUNT_SIGNAL,
  eventOfRecord,
  seriesOf,
  STREAM_TEMPLATES,
} from "@/features/streams/stream-templates";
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
import { ownedProject } from "./projects";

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

/** What the API returns: the stored stream without its project. */
function summaryOf({ projectId: _projectId, ...stream }: StoredStream) {
  return stream;
}

export const streamHandlers = [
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
