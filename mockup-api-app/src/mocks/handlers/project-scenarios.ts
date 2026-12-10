import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  businessRule,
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
import type { StoredProject, StoredScenario } from "../types";
import { ownedProject } from "./projects";
import { MAX_RECORDS } from "./resource-records";
import { stopSequences, syncSequences } from "./scenario-sequences";

type ScenarioTemplate = Schemas["ScenarioTemplate"];
type ScenarioPreset = Schemas["ScenarioPreset"];
type ScenarioNetwork = Schemas["ScenarioNetwork"];
type ScenarioData = Schemas["ScenarioData"];
type ScenarioDataRequest = Schemas["ScenarioDataRequest"];
type Parts = Omit<Schemas["ScenarioUpdateRequest"], "name" | "slug" | "data"> & {
  data: ScenarioData | null;
};

/*
 * A project's scenarios: situations that change several parts of the project at once (data,
 * network, access, endpoints, streams, webhooks) and are switched on and off together. The mock
 * server applies network, access and forced responses (see scenarioFor); serving records from a
 * scenario's data and changing streams and webhooks belong to the server.
 */

const PATH = "/api/projects/:projectId/scenarios";
const MAX_SCENARIOS = 20;
const NAME_MAX = 80;
const SLUG_MAX = 40;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY = 86_400_000;
const TEMPLATES: ReadonlySet<string> = new Set(["EMPTY", "SINGLE", "BULK", "SPARSE"]);
const AUTHS: ReadonlySet<string> = new Set(["UNAUTHORIZED", "EXPIRED", "FORBIDDEN"]);

/** Network that changes nothing, the base every preset edits. */
export const CALM_NETWORK: ScenarioNetwork = {
  latencyMs: 0,
  jitterMs: 0,
  errorRate: 0,
  errorStatus: 503,
  timeoutRate: 0,
  offline: false,
  rateLimitPerMinute: null,
};

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

function scenarioOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = projectOf(params.projectId);
  if (project instanceof Response) return project;
  const scenario = db.state.scenarios.find(
    (candidate) => candidate.projectId === project.id && candidate.id === params.id,
  );
  return scenario ? { project, scenario } : notFound("Scenario");
}

const toResponse = ({ projectId: _projectId, ...scenario }: StoredScenario) => scenario;
const ofProject = (projectId: string) =>
  db.state.scenarios.filter((scenario) => scenario.projectId === projectId);

/** The records a scenario's data would hold, counted. */
function dataFor(projectId: string, request: ScenarioDataRequest): ScenarioData | Response {
  const resources = db.state.resources.filter((resource) => resource.projectId === projectId);
  if (request.source === "SNAPSHOT") {
    const snapshot = db.state.snapshots.find(
      (candidate) => candidate.projectId === projectId && candidate.id === request.snapshotId,
    );
    if (!snapshot) return notFound("Snapshot");
    return {
      source: "SNAPSHOT",
      template: null,
      snapshotId: snapshot.id,
      snapshotName: snapshot.name,
      resourceCount: snapshot.resourceCount,
      recordCount: snapshot.recordCount,
    };
  }
  const template =
    request.source === "TEMPLATE" && request.template && TEMPLATES.has(request.template)
      ? request.template
      : null;
  if (request.source === "TEMPLATE" && !template) {
    return problem(400, "validation-error", "Invalid request", "Unknown data template");
  }
  const perResource = (count: number) => {
    if (template === "EMPTY") return 0;
    if (template === "SINGLE") return Math.min(1, count);
    if (template === "BULK") return MAX_RECORDS;
    return count;
  };
  return {
    source: template ? "TEMPLATE" : "CURRENT",
    template,
    snapshotId: null,
    snapshotName: null,
    resourceCount: resources.length,
    recordCount: resources.reduce((sum, resource) => sum + perResource(resource.records.length), 0),
  };
}

/** What a preset changes, as it is first saved. */
function presetParts(projectId: string, preset: ScenarioPreset | null): Parts {
  const parts: Parts = {
    data: null,
    network: null,
    auth: null,
    endpoints: [],
    streams: [],
    webhooks: [],
  };
  const data = (template: ScenarioTemplate) => {
    const made = dataFor(projectId, { source: "TEMPLATE", template });
    return made instanceof Response ? null : made;
  };
  switch (preset) {
    case "EMPTY_DATA":
      parts.data = data("EMPTY");
      break;
    case "BULK_DATA":
      parts.data = data("BULK");
      break;
    case "SPARSE_DATA":
      parts.data = data("SPARSE");
      break;
    case "SLOW_NETWORK":
      parts.network = { ...CALM_NETWORK, latencyMs: 1500, jitterMs: 1000 };
      break;
    case "FLAKY_SERVER":
      parts.network = {
        ...CALM_NETWORK,
        latencyMs: 200,
        jitterMs: 800,
        errorRate: 25,
        errorStatus: 502,
        timeoutRate: 5,
      };
      break;
    case "SERVER_DOWN":
      parts.network = { ...CALM_NETWORK, errorRate: 100, errorStatus: 503 };
      break;
    case "OFFLINE":
      parts.network = { ...CALM_NETWORK, offline: true };
      break;
    case "RATE_LIMITED":
      parts.network = { ...CALM_NETWORK, rateLimitPerMinute: 10 };
      break;
    case "LOGGED_OUT":
      parts.auth = "UNAUTHORIZED";
      break;
    case "EXPIRED_TOKEN":
      parts.auth = "EXPIRED";
      break;
    case "SALE_DAY":
      parts.data = data("BULK");
      parts.network = {
        ...CALM_NETWORK,
        latencyMs: 600,
        jitterMs: 900,
        errorRate: 3,
        errorStatus: 503,
      };
      parts.streams = db.state.streams
        .filter((stream) => stream.projectId === projectId)
        .map((stream) => ({
          streamId: stream.id,
          paused: false,
          speed: 5,
          dropRate: 0,
          duplicateRate: 0,
          disorderRate: 0,
        }));
      break;
    default:
      break;
  }
  return parts;
}

/** Name and header value, checked for a new or edited scenario. */
function identity(
  projectId: string,
  body: { name?: string | undefined; slug?: string | undefined },
  ignoreId?: string,
) {
  const name = body.name?.trim() ?? "";
  const slug = body.slug?.trim() ?? "";
  const invalid = new Validator()
    .required("name", name)
    .maxLength("name", name, NAME_MAX)
    .required("slug", slug)
    .maxLength("slug", slug, SLUG_MAX)
    .check("slug", slug === "" || SLUG.test(slug), "lowercase letters, digits and hyphens")
    .response();
  if (invalid) return invalid;
  if (ofProject(projectId).some((other) => other.slug === slug && other.id !== ignoreId)) {
    return conflict(`another scenario already uses the header value ${slug}`);
  }
  return { name, slug };
}

const rate = (value: unknown) => typeof value === "number" && value >= 0 && value <= 100;

/** The parts of an edit, checked; ids that are no longer in the project are dropped. */
function partsOf(projectId: string, body: Partial<Schemas["ScenarioUpdateRequest"]>) {
  const network = body.network ?? null;
  const validator = new Validator();
  if (network) {
    validator
      .check("network.latencyMs", network.latencyMs >= 0 && network.latencyMs <= 30_000, "0-30000")
      .check("network.jitterMs", network.jitterMs >= 0 && network.jitterMs <= 30_000, "0-30000")
      .check("network.errorRate", rate(network.errorRate), "0-100")
      .check("network.timeoutRate", rate(network.timeoutRate), "0-100")
      .check(
        "network.errorStatus",
        network.errorStatus >= 400 && network.errorStatus <= 599,
        "400-599",
      )
      .check(
        "network.rateLimitPerMinute",
        network.rateLimitPerMinute === null ||
          (network.rateLimitPerMinute >= 1 && network.rateLimitPerMinute <= 10_000),
        "1-10000",
      );
  }
  const auth = body.auth ?? null;
  validator.check("auth", auth === null || AUTHS.has(auth), "unknown access change");
  const invalid = validator.response();
  if (invalid) return invalid;

  let data: ScenarioData | null = null;
  if (body.data) {
    const made = dataFor(projectId, body.data);
    if (made instanceof Response) return made;
    data = made;
  }
  const endpoints = (body.endpoints ?? []).filter((override) =>
    db.state.endpoints.some(
      (endpoint) =>
        endpoint.projectId === projectId &&
        endpoint.id === override.endpointId &&
        endpoint.responses.some((response) => response.id === override.responseId),
    ),
  );
  const streams = (body.streams ?? []).filter((override) =>
    db.state.streams.some(
      (stream) => stream.projectId === projectId && stream.id === override.streamId,
    ),
  );
  const webhooks = (body.webhooks ?? []).filter((override) =>
    db.state.webhooks.some(
      (webhook) => webhook.projectId === projectId && webhook.id === override.webhookId,
    ),
  );
  return { data, network, auth, endpoints, streams, webhooks } satisfies Parts;
}

/** A first visit finds a few ready-made scenarios, none of them active. */
function seedOnce(project: StoredProject) {
  const key = `mockupapi:scenarios-seeded-v2:${project.id}`;
  if (globalThis.localStorage?.getItem(key)) return;
  globalThis.localStorage?.setItem(key, "1");
  if (ofProject(project.id).length > 0) return;
  const seeds: [string, string, ScenarioPreset, number][] = [
    ["Sin datos", "sin-datos", "EMPTY_DATA", 6],
    ["Servidor inestable", "servidor-inestable", "FLAKY_SERVER", 4],
    ["Sesión caducada", "sesion-caducada", "EXPIRED_TOKEN", 2],
    ["Día de rebajas", "dia-de-rebajas", "SALE_DAY", 1],
  ];
  for (const [name, slug, preset, daysAgo] of seeds) {
    const createdAt = new Date(Date.now() - daysAgo * DAY).toISOString();
    db.state.scenarios.push({
      id: newId(),
      projectId: project.id,
      name,
      slug,
      active: false,
      preset,
      createdAt,
      updatedAt: createdAt,
      ...presetParts(project.id, preset),
    });
  }
  db.commit();
}

const recentRequests = new Map<string, number[]>();

/**
 * The scenario a mock request is answered with: the one its X-Mockup-Scenario header names, or
 * else the project's active one. Counts the request for the rate limit.
 */
export function scenarioFor(project: StoredProject, request: Request) {
  syncSequences(project.id);
  const asked = request.headers.get("X-Mockup-Scenario")?.trim().toLowerCase();
  const scenario = asked
    ? ofProject(project.id).find((candidate) => candidate.slug === asked)
    : ofProject(project.id).find((candidate) => candidate.active);
  if (!scenario) return undefined;
  const now = Date.now();
  const recent = (recentRequests.get(scenario.id) ?? []).filter((at) => now - at < 60_000);
  recent.push(now);
  recentRequests.set(scenario.id, recent);
  return { scenario, requestsThisMinute: recent.length };
}

export const projectScenarioHandlers = [
  http.get(PATH, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    seedOnce(project);
    syncSequences(project.id);
    return HttpResponse.json(
      ofProject(project.id)
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map(toResponse),
    );
  }),

  http.post(PATH, async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["ScenarioCreateRequest"]>>(request);
    if (body instanceof Response) return body;
    const checked = identity(project.id, body);
    if (checked instanceof Response) return checked;
    if (ofProject(project.id).length >= MAX_SCENARIOS) {
      return businessRule(`a project keeps at most ${MAX_SCENARIOS} scenarios`);
    }
    const now = nowIso();
    const scenario: StoredScenario = {
      id: newId(),
      projectId: project.id,
      ...checked,
      active: false,
      preset: body.preset ?? null,
      createdAt: now,
      updatedAt: now,
      ...presetParts(project.id, body.preset ?? null),
    };
    db.state.scenarios.push(scenario);
    db.commit();
    return HttpResponse.json(toResponse(scenario), { status: 201 });
  }),

  http.delete(`${PATH}/active`, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    for (const scenario of ofProject(project.id)) scenario.active = false;
    stopSequences(project.id);
    db.commit();
    return noContent();
  }),

  http.get(`${PATH}/:id`, ({ params }) => {
    const found = scenarioOf(params);
    if (found instanceof Response) return found;
    return HttpResponse.json(toResponse(found.scenario));
  }),

  http.put(`${PATH}/:id`, async ({ params, request }) => {
    const found = scenarioOf(params);
    if (found instanceof Response) return found;
    const body = await readJson<Partial<Schemas["ScenarioUpdateRequest"]>>(request);
    if (body instanceof Response) return body;
    const checked = identity(found.project.id, body, found.scenario.id);
    if (checked instanceof Response) return checked;
    const parts = partsOf(found.project.id, body);
    if (parts instanceof Response) return parts;
    Object.assign(found.scenario, checked, parts, { updatedAt: nowIso() });
    db.commit();
    return HttpResponse.json(toResponse(found.scenario));
  }),

  http.delete(`${PATH}/:id`, ({ params }) => {
    const found = scenarioOf(params);
    if (found instanceof Response) return found;
    db.state.scenarios = db.state.scenarios.filter((other) => other.id !== found.scenario.id);
    db.commit();
    return noContent();
  }),

  http.post(`${PATH}/:id/activate`, ({ params }) => {
    const found = scenarioOf(params);
    if (found instanceof Response) return found;
    for (const scenario of ofProject(found.project.id)) {
      scenario.active = scenario.id === found.scenario.id;
    }
    // Switching by hand takes over from a running sequence.
    stopSequences(found.project.id);
    db.commit();
    return HttpResponse.json(toResponse(found.scenario));
  }),
];
