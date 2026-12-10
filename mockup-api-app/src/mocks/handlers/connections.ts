import { http, HttpResponse } from "msw";

import { connectorOf, FIELDS, type Connector } from "@/features/connectors/catalog";
import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  conflict,
  newId,
  noContent,
  notFound,
  nowIso,
  problem,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import type {
  DestinationOwner,
  StoredConnection,
  StoredDestination,
  StoredProject,
} from "../types";
import { ownedProject } from "./projects";

type ConnectionRequest = Schemas["ConnectionRequest"];
type DestinationRequest = Schemas["DestinationRequest"];

/*
 * A project's connections to outside services (Kafka, Kinesis, BigQuery...) and the stream
 * destinations that use them. Nothing leaves the browser here: a test passes unless a required
 * field is empty or an address contains "fail", and a destination's counters follow the stream's
 * rate while it runs, as a real one would.
 */

const CONNECTIONS = "/api/projects/:projectId/connections";
const OWNER_PATHS: Record<DestinationOwner, string> = {
  stream: "/api/projects/:projectId/streams/:ownerId/destinations",
  resource: "/api/projects/:projectId/resources/:ownerId/destinations",
  webhook: "/api/projects/:projectId/webhooks/:ownerId/destinations",
};
type RecordChange = Schemas["RecordChange"];
const RECORD_CHANGES: readonly RecordChange[] = ["CREATED", "UPDATED", "DELETED"];
/** How often, per minute, a resource changes or a webhook fires while it is on; for the counters. */
const QUIET_RATE = 3;
const NAME_MAX = 80;
const TARGET_MAX = 200;
const MINUTE = 60_000;
const HISTORY = 30;
const FORMATS: ReadonlySet<string> = new Set(["JSON", "NDJSON", "CSV", "AVRO", "PARQUET"]);
const COMPRESSIONS: ReadonlySet<string> = new Set(["NONE", "GZIP", "SNAPPY", "LZ4", "ZSTD"]);
const ADDRESS_FIELDS = ["host", "url", "bootstrapServers", "namespace", "workspaceUrl"] as const;

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

const usedBy = (connectionId: string) =>
  db.state.destinations.filter((destination) => destination.connectionId === connectionId).length;

function toConnection({ projectId: _p, secrets: _s, ...connection }: StoredConnection) {
  return { ...connection, usedBy: usedBy(connection.id) };
}

/** Checks a connection's body against what its service asks for. */
function connectionParts(body: Partial<ConnectionRequest>, saved?: StoredConnection) {
  const connector = typeof body.kind === "string" ? connectorOf(body.kind) : undefined;
  const invalid = new Validator()
    .required("name", body.name)
    .maxLength("name", body.name, NAME_MAX)
    .check("kind", Boolean(connector), "unknown service")
    .check("kind", !saved || saved.kind === body.kind, "a connection keeps its service")
    .response();
  if (invalid || !connector) return invalid ?? problem(400, "validation-error", "Invalid request");
  const settings: StoredConnection["settings"] = {};
  const secrets: Record<string, string> = { ...saved?.secrets };
  for (const key of connector.fields) {
    const spec = FIELDS[key];
    if (spec.secret) {
      const value = body.secrets?.[key];
      if (typeof value === "string" && value) secrets[key] = value;
    } else {
      const value = body.settings?.[key];
      if (value !== undefined && value !== "") settings[key] = value;
    }
  }
  return { connector, name: (body.name ?? "").trim(), settings, secrets };
}

/** Why a test of the connection fails, or null when it would work. */
function testFailure(connector: Connector, connection: StoredConnection): string | null {
  for (const key of connector.fields) {
    const spec = FIELDS[key];
    const present = spec.secret
      ? Boolean(connection.secrets[key])
      : connection.settings[key] !== undefined;
    if (spec.required && !present) return `Missing value for ${key}`;
  }
  for (const key of ADDRESS_FIELDS) {
    const value = connection.settings[key];
    if (typeof value === "string" && value.toLowerCase().includes("fail")) {
      return `Could not reach ${value}: connection refused`;
    }
  }
  if (connection.secrets.password === "wrong" || connection.secrets.apiKey === "wrong") {
    return "Authentication failed: the credentials were rejected";
  }
  return null;
}

/** Events per minute a destination's owner produces now: 0 while it is stopped. */
function rateOf(destination: StoredDestination) {
  switch (destination.ownerKind) {
    case "stream": {
      const stream = db.state.streams.find((candidate) => candidate.id === destination.ownerId);
      return stream?.status === "RUNNING" ? stream.eventsPerMinute : 0;
    }
    case "webhook": {
      const webhook = db.state.webhooks.find((candidate) => candidate.id === destination.ownerId);
      return webhook?.status === "ACTIVE" ? QUIET_RATE : 0;
    }
    default:
      return QUIET_RATE;
  }
}

/** Moves a destination's counters forward to now, at the rate its owner produces. */
function tick(destination: StoredDestination) {
  const connection = db.state.connections.find(
    (candidate) => candidate.id === destination.connectionId,
  );
  const now = Date.now();
  const minutes = Math.min(HISTORY, Math.floor((now - Date.parse(destination.tickedAt)) / MINUTE));
  const failing = connection?.status === "ERROR";
  const ownerRate = rateOf(destination);
  const sending = destination.enabled && ownerRate > 0 && !failing;
  destination.status = !destination.enabled
    ? "PAUSED"
    : failing
      ? "ERROR"
      : sending
        ? "SENDING"
        : "IDLE";
  destination.lastError = failing ? (connection?.lastError ?? null) : null;
  if (minutes <= 0) return;
  const rate = sending ? ownerRate : 0;
  for (let index = 0; index < minutes; index += 1) {
    const sent = rate ? Math.round(rate * (0.85 + Math.random() * 0.3)) : 0;
    destination.sentPerMinute = [...destination.sentPerMinute, sent].slice(-HISTORY);
    destination.sentCount += sent;
  }
  destination.tickedAt = new Date(
    now - ((now - Date.parse(destination.tickedAt)) % MINUTE),
  ).toISOString();
}

/** A new destination's history: as if it had been sending for the last half hour. */
function history(rate: number) {
  return Array.from({ length: HISTORY }, () =>
    rate ? Math.round(rate * (0.85 + Math.random() * 0.3)) : 0,
  );
}

const toDestination = ({
  projectId: _p,
  ownerKind: _k,
  ownerId: _o,
  tickedAt: _t,
  ...destination
}: StoredDestination) => destination;

function destinationParts(
  project: StoredProject,
  owner: DestinationOwner,
  body: Partial<DestinationRequest>,
) {
  const operations = owner === "resource" ? (body.operations ?? [...RECORD_CHANGES]) : null;
  const connection = db.state.connections.find(
    (candidate) => candidate.projectId === project.id && candidate.id === body.connectionId,
  );
  const batchSize = body.batchSize ?? 1;
  const batchIntervalMs = body.batchIntervalMs ?? 0;
  const invalid = new Validator()
    .check("connectionId", Boolean(connection), "unknown connection")
    .required("target", body.target)
    .maxLength("target", body.target, TARGET_MAX)
    .check("format", FORMATS.has(body.format ?? ""), "unknown format")
    .check("compression", COMPRESSIONS.has(body.compression ?? "NONE"), "unknown compression")
    .check("batchSize", batchSize >= 1 && batchSize <= 10_000, "must be between 1 and 10000")
    .check(
      "batchIntervalMs",
      batchIntervalMs >= 0 && batchIntervalMs <= 300_000,
      "must be between 0 and 300000",
    )
    .check(
      "operations",
      operations === null ||
        (operations.length > 0 && operations.every((change) => RECORD_CHANGES.includes(change))),
      "pick at least one change: CREATED, UPDATED or DELETED",
    )
    .response();
  if (invalid) return invalid;
  return {
    connectionId: body.connectionId ?? "",
    enabled: body.enabled ?? true,
    target: (body.target ?? "").trim(),
    format: body.format ?? "JSON",
    partitionKey: body.partitionKey?.trim() || null,
    batchSize,
    batchIntervalMs,
    compression: body.compression ?? "NONE",
    applyChaos: owner === "resource" ? false : (body.applyChaos ?? false),
    operations: operations && [...new Set(operations)],
  };
}

/** A first visit finds a working Kafka and a BigQuery, so the screens are not empty. */
function seedConnections(project: StoredProject) {
  const key = `mockupapi:connections-seeded-v1:${project.id}`;
  if (globalThis.localStorage?.getItem(key)) return;
  globalThis.localStorage?.setItem(key, "1");
  if (db.state.connections.some((connection) => connection.projectId === project.id)) return;
  const now = Date.now();
  const at = (minutesAgo: number) => new Date(now - minutesAgo * MINUTE).toISOString();
  const kafka: StoredConnection = {
    id: newId(),
    projectId: project.id,
    name: "Kafka de staging",
    kind: "KAFKA",
    settings: {
      bootstrapServers: "kafka-staging.interno:9092",
      securityProtocol: "SASL_SSL",
      saslMechanism: "PLAIN",
      username: "mockupapi",
    },
    secrets: { password: "secret" },
    secretsSet: ["password"],
    status: "OK",
    lastError: null,
    lastTestedAt: at(90),
    usedBy: 0,
    createdAt: at(60 * 24 * 3),
  };
  const bigquery: StoredConnection = {
    id: newId(),
    projectId: project.id,
    name: "Analítica",
    kind: "BIGQUERY",
    settings: { gcpProjectId: "analitica-prod" },
    secrets: { serviceAccountJson: "{}" },
    secretsSet: ["serviceAccountJson"],
    status: "UNTESTED",
    lastError: null,
    lastTestedAt: null,
    usedBy: 0,
    createdAt: at(60 * 24),
  };
  db.state.connections.push(kafka, bigquery);
  const stream = db.state.streams.find((candidate) => candidate.projectId === project.id);
  if (stream) {
    db.state.destinations.push({
      id: newId(),
      projectId: project.id,
      ownerKind: "stream",
      ownerId: stream.id,
      connectionId: kafka.id,
      enabled: true,
      target: `${stream.path.replaceAll(/[^a-z0-9]+/gi, "-").replaceAll(/^-|-$/g, "")}-eventos`,
      format: "JSON",
      partitionKey: null,
      batchSize: 1,
      batchIntervalMs: 0,
      compression: "NONE",
      applyChaos: false,
      operations: null,
      status: "SENDING",
      sentCount: 18_420,
      sentPerMinute: history(stream.eventsPerMinute),
      lastError: null,
      createdAt: at(60 * 24 * 2),
      tickedAt: at(0),
    });
  }
  db.commit();
}

function connectionOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = projectOf(params.projectId);
  if (project instanceof Response) return project;
  const connection = db.state.connections.find(
    (candidate) => candidate.projectId === project.id && candidate.id === params.id,
  );
  return connection ? { project, connection } : notFound("Connection");
}

/** The project and the stream, resource or webhook whose destinations a request is about. */
function ownerOf(
  kind: DestinationOwner,
  params: Record<string, string | readonly string[] | undefined>,
) {
  const project = projectOf(params.projectId);
  if (project instanceof Response) return project;
  const list =
    kind === "stream"
      ? db.state.streams
      : kind === "resource"
        ? db.state.resources
        : db.state.webhooks;
  const exists = list.some(
    (candidate) => candidate.projectId === project.id && candidate.id === params.ownerId,
  );
  if (!exists)
    return notFound(kind === "stream" ? "Stream" : kind === "resource" ? "Resource" : "Webhook");
  return { project, ownerId: String(params.ownerId) };
}

export const connectionHandlers = [
  http.get(CONNECTIONS, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    seedConnections(project);
    return HttpResponse.json(
      db.state.connections
        .filter((connection) => connection.projectId === project.id)
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map(toConnection),
    );
  }),

  http.post(CONNECTIONS, async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<ConnectionRequest>>(request);
    if (body instanceof Response) return body;
    const parts = connectionParts(body);
    if (parts instanceof Response) return parts;
    const connection: StoredConnection = {
      id: newId(),
      projectId: project.id,
      name: parts.name,
      kind: parts.connector.kind,
      settings: parts.settings,
      secrets: parts.secrets,
      secretsSet: Object.keys(parts.secrets),
      status: "UNTESTED",
      lastError: null,
      lastTestedAt: null,
      usedBy: 0,
      createdAt: nowIso(),
    };
    db.state.connections.push(connection);
    db.commit();
    return HttpResponse.json(toConnection(connection), { status: 201 });
  }),

  http.put(`${CONNECTIONS}/:id`, async ({ params, request }) => {
    const found = connectionOf(params);
    if (found instanceof Response) return found;
    const body = await readJson<Partial<ConnectionRequest>>(request);
    if (body instanceof Response) return body;
    const parts = connectionParts(body, found.connection);
    if (parts instanceof Response) return parts;
    const changed =
      JSON.stringify(parts.settings) !== JSON.stringify(found.connection.settings) ||
      JSON.stringify(parts.secrets) !== JSON.stringify(found.connection.secrets);
    Object.assign(found.connection, {
      name: parts.name,
      settings: parts.settings,
      secrets: parts.secrets,
      secretsSet: Object.keys(parts.secrets),
    });
    // When what it connects with changes, the last test no longer says anything about it.
    if (changed) Object.assign(found.connection, { status: "UNTESTED", lastError: null });
    db.commit();
    return HttpResponse.json(toConnection(found.connection));
  }),

  http.delete(`${CONNECTIONS}/:id`, ({ params }) => {
    const found = connectionOf(params);
    if (found instanceof Response) return found;
    const uses = usedBy(found.connection.id);
    if (uses > 0) return conflict(`the connection is used by ${uses} destination(s)`);
    db.state.connections = db.state.connections.filter(
      (connection) => connection.id !== found.connection.id,
    );
    db.commit();
    return noContent();
  }),

  http.post(`${CONNECTIONS}/:id/test`, ({ params }) => {
    const found = connectionOf(params);
    if (found instanceof Response) return found;
    const { connection } = found;
    const connector = connectorOf(connection.kind);
    const failure = connector ? testFailure(connector, connection) : "Unknown service";
    const latencyMs = failure ? 0 : 40 + Math.round(Math.random() * 180);
    Object.assign(connection, {
      status: failure ? "ERROR" : "OK",
      lastError: failure,
      lastTestedAt: nowIso(),
    });
    db.commit();
    return HttpResponse.json({
      ok: !failure,
      message: failure ?? `Connected in ${latencyMs} ms`,
      latencyMs,
      connection: toConnection(connection),
    });
  }),

  ...(["stream", "resource", "webhook"] as const).flatMap(destinationRoutes),
];

/** The destinations of one kind of owner: list, add, edit and remove. */
function destinationRoutes(kind: DestinationOwner) {
  const path = OWNER_PATHS[kind];
  const mine = (destination: StoredDestination, ownerId: string) =>
    destination.ownerKind === kind && destination.ownerId === ownerId;
  return [
    http.get(path, ({ params }) => {
      const found = ownerOf(kind, params);
      if (found instanceof Response) return found;
      seedConnections(found.project);
      const destinations = db.state.destinations.filter((destination) =>
        mine(destination, found.ownerId),
      );
      for (const destination of destinations) tick(destination);
      db.commit();
      return HttpResponse.json(
        destinations
          .toSorted((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
          .map(toDestination),
      );
    }),

    http.post(path, async ({ params, request }) => {
      const found = ownerOf(kind, params);
      if (found instanceof Response) return found;
      const body = await readJson<Partial<DestinationRequest>>(request);
      if (body instanceof Response) return body;
      const parts = destinationParts(found.project, kind, body);
      if (parts instanceof Response) return parts;
      const now = nowIso();
      const destination: StoredDestination = {
        id: newId(),
        projectId: found.project.id,
        ownerKind: kind,
        ownerId: found.ownerId,
        ...parts,
        status: "IDLE",
        sentCount: 0,
        sentPerMinute: Array.from({ length: HISTORY }, () => 0),
        lastError: null,
        createdAt: now,
        tickedAt: now,
      };
      tick(destination);
      db.state.destinations.push(destination);
      db.commit();
      return HttpResponse.json(toDestination(destination), { status: 201 });
    }),

    http.put(`${path}/:id`, async ({ params, request }) => {
      const found = ownerOf(kind, params);
      if (found instanceof Response) return found;
      const destination = db.state.destinations.find(
        (candidate) => mine(candidate, found.ownerId) && candidate.id === params.id,
      );
      if (!destination) return notFound("Destination");
      const body = await readJson<Partial<DestinationRequest>>(request);
      if (body instanceof Response) return body;
      const parts = destinationParts(found.project, kind, body);
      if (parts instanceof Response) return parts;
      Object.assign(destination, parts);
      tick(destination);
      db.commit();
      return HttpResponse.json(toDestination(destination));
    }),

    http.delete(`${path}/:id`, ({ params }) => {
      const found = ownerOf(kind, params);
      if (found instanceof Response) return found;
      const exists = db.state.destinations.some(
        (candidate) => mine(candidate, found.ownerId) && candidate.id === params.id,
      );
      if (!exists) return notFound("Destination");
      db.state.destinations = db.state.destinations.filter(
        (destination) => destination.id !== params.id,
      );
      db.commit();
      return noContent();
    }),
  ];
}
