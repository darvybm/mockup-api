import { fakerES_MX as faker } from "@faker-js/faker";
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
  STOP_KINDS,
  totalPerMinute,
  type StreamRhythm,
} from "@/features/streams/stream-rhythm";
import {
  CHAOS_KINDS,
  chaosProblems,
  NO_CHAOS,
  type StreamChaos,
} from "@/features/streams/stream-chaos";
import { linkOfField } from "@/features/streams/source-links";
import {
  eventProblems,
  stateAt,
  statesProblems,
  type SourceState,
} from "@/features/streams/stream-events";
import {
  DEFAULT_EMITTER,
  emitterProblems,
  MAX_SOURCES,
  pinnedOf,
  PREVIEW_MINUTES,
  PREVIEW_STEP_MINUTES,
  sourceId,
  sourceSeed,
  startOf,
  stateSeries,
  type StateValue,
  type StreamEmitter,
} from "@/features/streams/stream-emitter";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  conflict,
  newId,
  notFound,
  problem,
  nowIso,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import type { StoredStream } from "../types";
import { generateRecords } from "../resource-data";
import { readReplayFile, replayFiles } from "../replay-files";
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
function summaryOf(stored: StoredStream) {
  const { projectId: _projectId, fields: _fields, ...stream } = advanced(stored);
  return { ...stream, totalPerMinute: totalOf(stream) };
}

/** What a stream's page gets: everything but its project. */
function detailOf(stored: StoredStream) {
  const { projectId: _projectId, ...stream } = advanced(stored);
  return { ...stream, totalPerMinute: totalOf(stream) };
}

/** A secret for the control endpoints, such as "ck_9f2c…". */
const newControlKey = () => `ck_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;

/** A replay from its first event: how long a pass takes at its speed or the stream's rate. */
function playbackOf(stream: StoredStream): StoredStream["playback"] {
  const { replay } = stream;
  if (stream.source !== "REPLAY" || !replay) return null;
  const perMinute = Math.max(totalOf(stream), 0.1);
  const passSeconds =
    replay.timing === "ORIGINAL" && replay.durationSeconds
      ? replay.durationSeconds / replay.speed
      : (replay.events / perMinute) * 60;
  return { passStartedAt: nowIso(), pass: 1, passSeconds, finished: false };
}

/** A count from zero towards the rhythm's stop, or null when it has none. */
function runOf(stream: Pick<StoredStream, "rhythm">): StoredStream["run"] {
  return stream.rhythm.stop ? { sent: 0, seconds: 0, countedAt: nowIso(), finished: false } : null;
}

/**
 * Brings the count towards the stop up to now, at the stream's base rate while it runs; on
 * reaching the stop, the stream pauses, as the server would leave it.
 */
function counted(stream: StoredStream) {
  const { run } = stream;
  const stop = stream.rhythm.stop;
  if (!run || !stop) return;
  const now = Date.now();
  if (stream.status === "RUNNING" && !run.finished) {
    const seconds = Math.max(0, (now - Date.parse(run.countedAt)) / 1000);
    run.seconds += seconds;
    run.sent += Math.round((seconds / 60) * totalOf(stream));
    const reached =
      stop.kind === "EVENTS" ? run.sent >= stop.value : run.seconds >= stop.value * 60;
    if (reached) {
      run.finished = true;
      if (stop.kind === "EVENTS") run.sent = stop.value;
      else run.seconds = stop.value * 60;
      stream.status = "PAUSED";
    }
  }
  run.countedAt = new Date(now).toISOString();
  db.commit();
}

/**
 * Brings a replay up to now: on to the next pass when one ends, or, without loop, finished at the
 * last event with the stream paused, as the server would leave it.
 */
function advanced(stream: StoredStream): StoredStream {
  counted(stream);
  const { playback, replay } = stream;
  if (!playback || !replay || playback.finished || stream.status !== "RUNNING") return stream;
  const elapsed = (Date.now() - Date.parse(playback.passStartedAt)) / 1000;
  if (elapsed < playback.passSeconds) return stream;
  if (replay.loop) {
    const passes = Math.floor(elapsed / playback.passSeconds);
    playback.pass += passes;
    playback.passStartedAt = new Date(
      Date.parse(playback.passStartedAt) + passes * playback.passSeconds * 1000,
    ).toISOString();
  } else {
    playback.finished = true;
    stream.status = "PAUSED";
  }
  db.commit();
  return stream;
}

/**
 * The whole stream's base rate: its rate times its entities when the rhythm is per entity; or,
 * playing a file back with its own times, the file's events over its length at the speed chosen.
 */
function totalOf(
  stream: Pick<StoredStream, "eventsPerMinute" | "rhythm" | "entityCount" | "source" | "replay">,
) {
  const { replay } = stream;
  if (stream.source === "REPLAY" && replay?.timing === "ORIGINAL" && replay.durationSeconds) {
    return Math.round(((replay.events * 60) / replay.durationSeconds) * replay.speed * 10) / 10;
  }
  return totalPerMinute(stream.eventsPerMinute, stream.rhythm, stream.entityCount);
}

/**
 * A source's traits: drawn from a seed of its own, so a source keeps them every time, with what
 * was set by hand for it in their place.
 */
function traitsOf(emitter: StreamEmitter, index: number, projectId: string) {
  if (emitter.traits.length === 0) return {};
  faker.seed(sourceSeed(index, emitter.seed));
  const [traits = {}] = generateRecords(emitter.traits, 1, idsIn(projectId));
  faker.seed();
  const pinned = pinnedOf(emitter, index);
  for (const trait of emitter.traits) {
    if (trait.name in pinned) traits[trait.name] = pinned[trait.name];
  }
  return traits;
}

/** A live value of a source at a point of its preview, from where it starts. */
const liveAt = (emitter: StreamEmitter, value: StateValue, index: number, point: number) =>
  stateSeries(value, sourceSeed(index, emitter.seed), pinnedOf(emitter, index)[value.name])[
    point
  ] ?? null;

/**
 * One event made from a stream's fields, sent by one of its sources: fields linked to the
 * source take its id, its traits and its state as it is now. Without an index the source is
 * any of them, at the current moment; with one, that source at the start of its preview.
 */
function eventOf(
  fields: ResourceField[],
  entityCount: number,
  projectId: string,
  emitter: StreamEmitter,
  index?: number,
  /** The state the source is taken to be in, as for an event sent on entering it. */
  inState?: SourceState | null,
  /** The states in which a field has a value; out of them it goes as null. */
  fieldStates: Record<string, string[]> = {},
) {
  const [event = {}] = generateRecords(fields, 1, idsIn(projectId));
  const linked = fields.filter((field) => linkOfField(field) !== null);
  if (linked.length === 0 && emitter.states.length === 0) return event;
  const at = index ?? Math.floor(Math.random() * Math.max(entityCount, 1));
  const point =
    index === undefined
      ? Math.floor(((Date.now() / 60_000) % PREVIEW_MINUTES) / PREVIEW_STEP_MINUTES)
      : 0;
  const traits = traitsOf(emitter, at, projectId);
  // The state it is in now, and the live values that state holds.
  const minute = index === undefined ? Math.floor(Date.now() / 60_000) : 0;
  const current = inState ?? stateAt(emitter, at, minute);
  for (const field of linked) {
    const link = linkOfField(field);
    if (!link) continue;
    if (link.kind === "id") event[field.name] = sourceId(emitter, at);
    else if (link.kind === "trait") event[field.name] = traits[link.name ?? ""] ?? null;
    else if (link.kind === "status") event[field.name] = current?.name ?? null;
    else {
      const held = current?.hold.find((hold) => hold.value === link.name);
      const value = emitter.state.find((candidate) => candidate.name === link.name);
      event[field.name] = held ? held.to : value ? liveAt(emitter, value, at, point) : null;
    }
  }
  // Fields with a value only in some states go as null in the rest; the shape stays the same.
  if (current && emitter.enabled) {
    for (const [name, states] of Object.entries(fieldStates)) {
      if (name in event && !states.includes(current.name)) event[name] = null;
    }
  }
  return event;
}

/**
 * The state a notice's example is taken in: the one it enters, or where the one it leaves goes
 * next; for the regular event, the first state that sends.
 */
function sampleState(emitter: StreamEmitter, trigger: Schemas["StreamNoticeTrigger"] | string[]) {
  const named = (name: string | undefined) =>
    emitter.states.find((state) => state.name === name) ?? null;
  if (Array.isArray(trigger)) return named(trigger[0]);
  if (trigger.kind === "ENTER") return named(trigger.states[0]);
  if (trigger.kind === "EXIT") return named(named(trigger.states[0])?.next[0]?.to);
  return null;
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

/** A source as sent: its name and prefix, and lists of traits and state values. */
const isEmitter = (value: unknown): value is StreamEmitter => {
  if (typeof value !== "object" || value === null) return false;
  const emitter = value as Record<string, unknown>;
  return (
    typeof emitter.enabled === "boolean" &&
    typeof emitter.name === "string" &&
    typeof emitter.idPrefix === "string" &&
    Array.isArray(emitter.traits) &&
    Array.isArray(emitter.state) &&
    Array.isArray(emitter.states) &&
    typeof emitter.seed === "number" &&
    typeof emitter.pinned === "object" &&
    emitter.pinned !== null
  );
};

const isStop = (value: unknown) =>
  value === null ||
  (typeof value === "object" &&
    value !== null &&
    STOP_KINDS.some((kind) => kind === (value as { kind?: unknown }).kind) &&
    typeof (value as { value?: unknown }).value === "number");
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
  ].every((key) => typeof (value as Record<string, unknown>)[key] === "number") &&
  isStop((value as { stop?: unknown }).stop);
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

type ClientDetail = Schemas["StreamClientDetailResponse"];
type Recording = Schemas["StreamRecording"];

/** An event as the stream sends it: its sample, with a notice now and then. */
function eventFor(stream: StoredStream, index: number): Record<string, unknown> {
  const notices = Object.entries(stream.noticeSamples);
  const pick = notices.length > 0 && index % 12 === 5 ? notices[index % notices.length] : undefined;
  if (pick) return { [stream.typeField]: pick[0], ...pick[1] };
  return stream.notices.length > 0
    ? { [stream.typeField]: stream.eventName, ...stream.sample }
    : { ...stream.sample };
}

/** What happened to a client's connection, made up from where it sits in the list. */
function clientDetailOf(stream: StoredStream, client: StreamClient): ClientDetail {
  const index = Number(client.id.split("-").at(-1) ?? 1);
  const connected = Date.parse(client.connectedAt);
  const history: ClientDetail["history"] = [];
  const at = (minutes: number) => new Date(connected + minutes * 60_000).toISOString();
  history.push({ at: at(0), kind: "CONNECTED", chaos: null });
  if (stream.channel === "WEBSOCKET") history.push({ at: at(0), kind: "SUBSCRIBED", chaos: null });
  const disconnects = stream.chaos.active.find(
    (kind) => kind === "DISCONNECTS" || kind === "MASS_DISCONNECT" || kind === "TOKEN_EXPIRY",
  );
  if (disconnects && index % 2 === 1) {
    history.push({ at: at(1 + (index % 3)), kind: "DROPPED", chaos: disconnects });
    history.push({ at: at(1 + (index % 3) + 0.05), kind: "RECONNECTED", chaos: null });
  }
  if (stream.status === "PAUSED") history.push({ at: nowIso(), kind: "PAUSED", chaos: null });
  const sources = stream.entityCount > 1 && index % 3 === 0 ? ["1", "2", "3"] : [];
  const types = stream.notices.length > 0 && index % 2 === 0 ? [stream.notices[0]?.name ?? ""] : [];
  const gap = 60_000 / Math.max(1, stream.eventsPerMinute);
  const last = stream.status === "PAUSED" ? Date.now() - 60_000 : Date.now();
  const recent = Array.from({ length: Math.min(30, client.eventsReceived) }, (_, offset) => ({
    at: new Date(last - offset * gap).toISOString(),
    event: eventFor(stream, index * 31 + offset),
  }));
  return {
    ...client,
    subscription: stream.channel === "WEBSOCKET" ? { sources, types } : null,
    history: history.toReversed(),
    recent,
  };
}

const RECORDING_MAX_EVENTS = 10_000;
const RECORDING_MAX_MS = 5 * 60_000;
/** Recordings kept per stream; older ones go. */
const RECORDINGS_KEPT = 10;

interface StoredRecording extends Recording {
  /** Events a second while it records. */
  rate: number;
}

/** Each stream's recordings, newest first; lost on reload, as a real server's would be later. */
const recordings = new Map<string, StoredRecording[]>();

/** Brings a running recording up to now, ending it at a limit. */
function settled(recording: StoredRecording): StoredRecording {
  if (recording.status === "DONE") return recording;
  const started = Date.parse(recording.startedAt);
  const elapsed = Math.min(Date.now() - started, RECORDING_MAX_MS);
  const events = Math.floor((elapsed / 1000) * recording.rate);
  if (events >= RECORDING_MAX_EVENTS) {
    const reached = started + (RECORDING_MAX_EVENTS / recording.rate) * 1000;
    return Object.assign(recording, {
      events: RECORDING_MAX_EVENTS,
      status: "DONE",
      stoppedBy: "LIMIT",
      endedAt: new Date(reached).toISOString(),
    });
  }
  if (elapsed >= RECORDING_MAX_MS) {
    return Object.assign(recording, {
      events,
      status: "DONE",
      stoppedBy: "LIMIT",
      endedAt: new Date(started + RECORDING_MAX_MS).toISOString(),
    });
  }
  recording.events = events;
  return recording;
}

const publicRecording = ({ rate: _rate, ...recording }: StoredRecording): Recording => recording;

function streamOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = context(params.projectId);
  if (project instanceof Response) return project;
  return (
    db.state.streams.find(
      (candidate) => candidate.projectId === project.id && candidate.id === params.id,
    ) ?? notFound("Stream")
  );
}

function recordingsOf(stream: StoredStream) {
  const list = recordings.get(stream.id) ?? [];
  list.forEach(settled);
  return list;
}

export const streamHandlers = [
  http.get(`${PATH}/:id/clients/:clientId`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const client = clientsOf(stream).find((candidate) => candidate.id === params.clientId);
    return client ? HttpResponse.json(clientDetailOf(stream, client)) : notFound("Client");
  }),

  // Sends an event now to every client, outside the rhythm.
  http.post(`${PATH}/:id/events`, async ({ params, request }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const body = await readJson<Partial<Schemas["StreamSendEventRequest"]>>(request);
    if (body instanceof Response) return body;
    const invalid = new Validator()
      .check(
        "event",
        typeof body.event === "object" && body.event !== null && !Array.isArray(body.event),
        "must be a JSON object",
      )
      .response();
    if (invalid) return invalid;
    return HttpResponse.json({ clients: stream.clients, sentAt: nowIso() }, { status: 202 });
  }),

  // Puts a source in a state now; it goes on with its usual changes from there.
  http.post(`${PATH}/:id/sources/:sourceId/state`, async ({ params, request }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const body = await readJson<Partial<Schemas["StreamForceStateRequest"]>>(request);
    if (body instanceof Response) return body;
    const known = Array.from({ length: stream.entityCount }, (_, index) =>
      sourceId(stream.emitter, index),
    );
    if (stream.source !== "FIELDS" || !known.includes(String(params.sourceId))) {
      return notFound("Source");
    }
    const invalid = new Validator()
      .check(
        "state",
        stream.emitter.states.some((state) => state.name === body.state),
        "must be one of the source's states",
      )
      .response();
    if (invalid) return invalid;
    return new HttpResponse(null, { status: 204 });
  }),

  // Starts over: the same events again from the seed, or the replay from its first event.
  http.post(`${PATH}/:id/restart`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    stream.playback = playbackOf(stream);
    stream.run = runOf(stream);
    stream.status = "RUNNING";
    db.commit();
    return HttpResponse.json(detailOf(stream));
  }),

  // A new control key; the old one stops working at once.
  http.post(`${PATH}/:id/control-key`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    stream.controlKey = newControlKey();
    db.commit();
    return HttpResponse.json(detailOf(stream));
  }),

  // Reads a file of events to play back; nothing plays until the stream is saved with it.
  http.post(`${PATH}/:id/replay-files`, async ({ params, request }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const body = await readJson<Partial<Schemas["StreamReplayFileRequest"]>>(request);
    if (body instanceof Response) return body;
    const invalid = new Validator()
      .required("name", body.name)
      .check("content", typeof body.content === "string", "must be the file's text")
      .response();
    if (invalid) return invalid;
    const read = readReplayFile(body.name ?? "", body.content ?? "");
    if ("problem" in read) return problem(400, "invalid-file", "File not readable", read.problem);
    const file = { id: newId(), name: (body.name ?? "").trim(), ...read };
    replayFiles.set(file.id, file);
    const { all: _all, ...summary } = file;
    return HttpResponse.json(summary, { status: 201 });
  }),

  http.get(`${PATH}/:id/recordings`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    return HttpResponse.json(recordingsOf(stream).map(publicRecording));
  }),

  // Starts recording; one at a time per stream.
  http.post(`${PATH}/:id/recordings`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const list = recordingsOf(stream);
    if (list.some((recording) => recording.status === "RECORDING")) {
      return conflict("This stream is already recording.");
    }
    const recording: StoredRecording = {
      id: newId(),
      startedAt: nowIso(),
      endedAt: null,
      events: 0,
      status: "RECORDING",
      stoppedBy: null,
      rate: stream.status === "RUNNING" ? stream.eventsPerMinute / 60 : 0,
    };
    recordings.set(stream.id, [recording, ...list].slice(0, RECORDINGS_KEPT));
    return HttpResponse.json(publicRecording(recording), { status: 201 });
  }),

  http.post(`${PATH}/:id/recordings/:recordingId/stop`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const recording = recordingsOf(stream).find((candidate) => candidate.id === params.recordingId);
    if (!recording) return notFound("Recording");
    if (recording.status === "RECORDING") {
      Object.assign(recording, { status: "DONE", stoppedBy: "USER", endedAt: nowIso() });
    }
    return HttpResponse.json(publicRecording(recording));
  }),

  http.delete(`${PATH}/:id/recordings/:recordingId`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const list = recordingsOf(stream);
    const remaining = list.filter((recording) => recording.id !== params.recordingId);
    if (remaining.length === list.length) return notFound("Recording");
    recordings.set(stream.id, remaining);
    return new HttpResponse(null, { status: 204 });
  }),

  // The recorded events, one JSON object per line.
  http.get(`${PATH}/:id/recordings/:recordingId/events`, ({ params }) => {
    const stream = streamOf(params);
    if (stream instanceof Response) return stream;
    const recording = recordingsOf(stream).find((candidate) => candidate.id === params.recordingId);
    if (!recording) return notFound("Recording");
    const started = Date.parse(recording.startedAt);
    const gap = recording.rate > 0 ? 1000 / recording.rate : 0;
    const lines = Array.from({ length: recording.events }, (_, index) =>
      JSON.stringify({
        at: new Date(started + index * gap).toISOString(),
        event: eventFor(stream, index),
      }),
    );
    return new HttpResponse(lines.join("\n") + (lines.length > 0 ? "\n" : ""), {
      headers: { "Content-Type": "application/x-ndjson" },
    });
  }),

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
      // Without sources the stream sends as one.
      entityCount: resource || !template?.emitter.enabled ? 1 : (body.entityCount ?? 1),
      clients: 0,
      fields: template ? template.fields : [],
      emitter: template ? template.emitter : DEFAULT_EMITTER,
      rhythm: defaultRhythm(body.eventsPerMinute ?? 60),
      chaos: NO_CHAOS,
      fieldStates: {},
      notices: [],
      typeField: "type",
      eventName: "update",
      noticeSamples: {},
      replay: null,
      seed: null,
      playback: null,
      run: null,
      controlKey: newControlKey(),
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
    // A seed asks for the same event every time: that of the source at that position.
    const seed = typeof body.seed === "number" ? body.seed : undefined;
    const emitter = isEmitter(body.emitter) ? body.emitter : DEFAULT_EMITTER;
    if (seed !== undefined) faker.seed(sourceSeed(seed, emitter.seed) + 1);
    const fieldStates =
      typeof body.fieldStates === "object" && body.fieldStates !== null ? body.fieldStates : {};
    const event = eventOf(
      fields,
      body.entityCount ?? 1,
      project.id,
      emitter,
      seed,
      undefined,
      fieldStates,
    );
    if (seed !== undefined) faker.seed();
    return HttpResponse.json({ event });
  }),

  // A page of the sources a stream would make: their ids, traits and where live values start.
  http.post(`${PATH}/sources`, async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["StreamSourcesRequest"]>>(request);
    if (body instanceof Response) return body;
    const emitter = isEmitter(body.emitter) ? body.emitter : DEFAULT_EMITTER;
    const count = Math.min(Math.max(body.entityCount ?? 1, 1), MAX_SOURCES);
    const query = (body.query ?? "").trim().toLowerCase();
    const size = Math.min(Math.max(body.size ?? 10, 1), 100);
    const page = Math.max(body.page ?? 0, 0);
    const matching = Array.from({ length: count }, (_, index) => index).filter((index) =>
      sourceId(emitter, index).toLowerCase().includes(query),
    );
    const content = matching.slice(page * size, (page + 1) * size).map((index) => {
      const pinned = pinnedOf(emitter, index);
      const values: Record<string, unknown> = { ...traitsOf(emitter, index, project.id) };
      for (const value of emitter.state) {
        values[value.name] = startOf(value, sourceSeed(index, emitter.seed), pinned[value.name]);
      }
      return { number: index + 1, id: sourceId(emitter, index), values };
    });
    return HttpResponse.json({ content, totalElements: matching.length });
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
    const replay = body.source === "REPLAY" ? body.replay : null;
    // The first event it would play: a file's first, or a recording's.
    const replayFirst = !replay
      ? undefined
      : replay.from === "FILE"
        ? (replayFiles.get(replay.id)?.sample[0] ??
          (stream.replay?.id === replay.id ? stream.sample : undefined))
        : recordingsOf(stream).some((recording) => recording.id === replay.id)
          ? stream.replay?.id === replay.id
            ? stream.sample
            : eventFor(stream, 0)
          : undefined;
    const charted =
      body.source === "REPLAY"
        ? typeof replayFirst?.[body.chartField ?? ""] === "number"
          ? {
              name: body.chartField ?? "",
              type: "NUMBER" as const,
              generator: null,
              args: [],
              required: false,
              unique: false,
              references: null,
            }
          : undefined
        : (body.source === "RESOURCE" ? (resource?.fields ?? []) : fields).find(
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
        "emitter",
        isEmitter(body.emitter) &&
          !emitterProblems(body.emitter, body.entityCount ?? 1).any &&
          !statesProblems(body.emitter).any,
        "must be a valid source",
      )
      .check(
        "notices",
        Array.isArray(body.notices) &&
          typeof body.fieldStates === "object" &&
          body.fieldStates !== null &&
          typeof body.typeField === "string" &&
          typeof body.eventName === "string" &&
          (!isEmitter(body.emitter) ||
            !eventProblems({
              source: body.source ?? "FIELDS",
              fields,
              emitter: body.emitter,
              fieldStates: body.fieldStates,
              notices: body.notices,
              typeField: body.typeField,
              eventName: body.eventName,
            }).any),
        "must be valid events",
      )
      .check(
        "source",
        body.source === "FIELDS" || body.source === "RESOURCE" || body.source === "REPLAY",
        "must be FIELDS, RESOURCE or REPLAY",
      )
      .check(
        "replay",
        body.source !== "REPLAY" ||
          (replay != null &&
            replayFirst !== undefined &&
            (replay.timing === "RHYTHM" ||
              (replay.timing === "ORIGINAL" && replay.durationSeconds !== null)) &&
            [1, 2, 10].includes(replay.speed) &&
            typeof replay.loop === "boolean"),
        "needs events to play: a file uploaded or a recording, with times for ORIGINAL timing",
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
      .check(
        "seed",
        body.seed == null ||
          (Number.isInteger(body.seed) && body.seed >= 0 && body.seed <= 2_147_483_647),
        "must be an integer from 0 to 2147483647, or null",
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
    stream.emitter = isEmitter(body.emitter) ? body.emitter : stream.emitter;
    // Without sources the stream sends as one.
    stream.entityCount =
      resource || replay || !stream.emitter.enabled ? 1 : (body.entityCount ?? stream.entityCount);
    stream.source = body.source ?? "FIELDS";
    stream.fields = fields;
    // A resource sends its records as they are; these wait for the stream to switch back.
    stream.fieldStates = body.fieldStates ?? {};
    stream.notices = body.notices ?? [];
    stream.typeField = body.typeField?.trim() || "type";
    stream.eventName = body.eventName?.trim() || "update";
    stream.resourcePath = resource ? resource.basePath : null;
    stream.resourceMode = resource ? (body.resourceMode ?? "NEW") : null;
    const replayChanged = JSON.stringify(stream.replay) !== JSON.stringify(replay ?? null);
    stream.replay = replay ?? null;
    stream.chartField = charted ? charted.name : null;
    // A unit goes with a charted field; a count of events has none.
    stream.unit = charted ? body.unit?.trim() || null : null;
    const stopBefore = JSON.stringify(stream.rhythm.stop);
    stream.rhythm = isRhythm(body.rhythm) ? body.rhythm : stream.rhythm;
    // A new stop counts from now; the same one keeps its count.
    if (JSON.stringify(stream.rhythm.stop) !== stopBefore) stream.run = runOf(stream);
    stream.chaos = isChaos(body.chaos) ? body.chaos : stream.chaos;
    stream.seed = body.seed ?? null;
    stream.eventsPerMinute = body.eventsPerMinute ?? stream.eventsPerMinute;
    const make = (extra: ResourceField[], state: SourceState | null) =>
      eventOf(
        [...fields, ...extra],
        stream.entityCount,
        project.id,
        stream.emitter,
        undefined,
        state,
        stream.fieldStates,
      );
    // With notices, every event says which it is.
    const named = (name: string, event: Record<string, unknown>) =>
      stream.notices.length > 0 ? { [stream.typeField]: name, ...event } : event;
    stream.noticeSamples =
      resource || replay
        ? {}
        : Object.fromEntries(
            stream.notices.map((notice) => [
              notice.name,
              named(notice.name, make(notice.fields, sampleState(stream.emitter, notice.trigger))),
            ]),
          );
    stream.sample = replayFirst
      ? replayFirst
      : resource
        ? eventOfRecord(resource.records[0] ?? {}, stream.resourceMode ?? "NEW")
        : named(
            stream.eventName,
            make(
              [],
              sampleState(
                stream.emitter,
                stream.emitter.states.filter((state) => !state.silent).map((state) => state.name),
              ),
            ),
          );
    if (chartChanged) {
      stream.recent = seriesOf(
        signalOf(charted, charted ? stream.sample[charted.name] : undefined),
        CHART_POINTS,
      );
    }
    if (replayChanged || stream.source !== "REPLAY") stream.playback = playbackOf(stream);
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
    // Resuming a replay that ended plays it again from its first event.
    if (body.status === "RUNNING" && stream.playback?.finished)
      stream.playback = playbackOf(stream);
    // Counted up to the change, so paused time is left out; one that reached its stop starts over.
    counted(stream);
    if (body.status === "RUNNING" && stream.run?.finished) stream.run = runOf(stream);
    stream.status = body.status;
    stream.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(summaryOf(stream));
  }),
];
