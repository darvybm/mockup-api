import { delay, http, HttpResponse } from "msw";

import { fromDetail } from "@/features/endpoints/editor/endpoint-form";
import { errorBody, simulate } from "@/features/endpoints/editor/simulate";
import { findRoute } from "@/features/endpoints/route-match";

import { db } from "../db";
import { cutBody, inspectorLog, maskedHeaders } from "../inspector-log";
import type { Endpoint, StoredProject, StoredScenario } from "../types";
import { scenarioFor } from "./project-scenarios";

/** A problem response in the project's error format, as the mock server sends it. */
function mockError(
  format: "PROBLEM_DETAILS" | "SIMPLE",
  status: number,
  message: string,
  instance: string,
  headers: Record<string, string> = {},
) {
  const { contentType, body } = errorBody(format, status, message, instance);
  return new HttpResponse(body, { status, headers: { "Content-Type": contentType, ...headers } });
}

/**
 * The mock APIs themselves (/m/{publicId}/...) in mock mode, so the console can send real
 * requests. They answer with the same evaluation as the test drawer: route, enabled, expiry,
 * authentication (presence only), rules, delay and simulated failures.
 */
interface Answer {
  response: Response;
  endpoint?: Endpoint;
  responseName?: string | null;
  responseId?: string | null;
}

const ACCESS: Record<NonNullable<StoredScenario["auth"]>, [number, string, string | null]> = {
  UNAUTHORIZED: [401, "Missing or invalid credentials", "Bearer"],
  EXPIRED: [401, "The access token expired", 'Bearer error="invalid_token"'],
  FORBIDDEN: [403, "You do not have permission for this resource", null],
};
const TIMEOUT_MS = 8000;

/**
 * What a scenario does before the endpoint is looked at: no connection, refused access, the rate
 * limit, latency, failures and timeouts. Undefined lets the request go on.
 */
async function scenarioAnswer(
  scenario: StoredScenario,
  requestsThisMinute: number,
  format: "PROBLEM_DETAILS" | "SIMPLE",
  instance: string,
): Promise<Response | undefined> {
  const network = scenario.network;
  if (network?.offline) return HttpResponse.error();
  if (scenario.auth) {
    const [status, message, challenge] = ACCESS[scenario.auth];
    return mockError(
      format,
      status,
      message,
      instance,
      challenge ? { "WWW-Authenticate": challenge } : {},
    );
  }
  if (!network) return undefined;
  if (network.rateLimitPerMinute !== null && requestsThisMinute > network.rateLimitPerMinute) {
    return mockError(format, 429, "Too many requests", instance, { "Retry-After": "60" });
  }
  const latency = network.latencyMs + Math.floor(Math.random() * (network.jitterMs + 1));
  if (latency > 0) await delay(latency);
  if (Math.random() * 100 < network.timeoutRate) {
    await delay(TIMEOUT_MS);
    return mockError(format, 504, "The server took too long to answer", instance);
  }
  if (Math.random() * 100 < network.errorRate) {
    return mockError(format, network.errorStatus, "Simulated by the scenario", instance);
  }
  return undefined;
}

async function answer(request: Request, project: StoredProject): Promise<Answer> {
  const applied = scenarioFor(project, request);
  const result = await answerWith(
    request,
    project,
    applied?.scenario,
    applied?.requestsThisMinute ?? 0,
  );
  // Says which scenario answered, so the console and the inspector show it.
  if (applied && result.response.type !== "error") {
    result.response.headers.set("X-Mockup-Scenario", applied.scenario.slug);
  }
  return result;
}

async function answerWith(
  request: Request,
  project: StoredProject,
  scenario: StoredScenario | undefined,
  requestsThisMinute: number,
): Promise<Answer> {
  const url = new URL(request.url);
  const format = project.settings.errorFormat;
  const path = url.pathname.slice(`/m/${project.publicId}`.length) || "/";
  if (scenario) {
    const early = await scenarioAnswer(scenario, requestsThisMinute, format, url.pathname);
    if (early) return { response: early };
  }
  const endpoints = db.state.endpoints.filter((endpoint) => endpoint.projectId === project.id);
  const route = findRoute(endpoints, request.method, path);
  if (route.kind === "none") {
    return { response: mockError(format, 404, "No endpoint matches this path", url.pathname) };
  }
  if (route.kind === "wrongMethod") {
    return {
      response: mockError(format, 405, "Method not allowed for this path", url.pathname, {
        Allow: route.allow.join(", "),
      }),
    };
  }

  const values = fromDetail(route.endpoint);
  // A scenario can force one of the endpoint's responses, whatever its rules say.
  const forcedId = scenario?.endpoints.find(
    (override) => override.endpointId === route.endpoint.id,
  )?.responseId;
  const forcedIndex = values.responses.findIndex((response) => response.uid === forcedId);
  const evaluated =
    forcedIndex === -1
      ? values
      : {
          ...values,
          responses: [{ ...values.responses[forcedIndex]!, defaultResponse: true, rules: [] }],
        };
  const outcome = simulate(
    evaluated,
    {
      params: route.params,
      query: [...url.searchParams.entries()],
      headers: [...request.headers.entries()],
      body: await request.clone().text(),
    },
    {
      auth: project.auth,
      errorFormat: format,
      defaultDelayMs: project.settings.defaultDelayMs,
    },
    url.pathname,
    Date.now(),
  );
  if (outcome.delayMs > 0) await delay(outcome.delayMs);
  const answered = outcome.kind === "response" || outcome.kind === "failure";
  const chosenIndex = forcedIndex === -1 ? outcome.responseIndex : forcedIndex;
  const chosen = chosenIndex === undefined ? undefined : values.responses[chosenIndex];
  return {
    response: new HttpResponse(request.method === "HEAD" ? null : outcome.body || null, {
      status: outcome.status,
      headers: outcome.headers,
    }),
    // As the server: disabled, expired and unauthorized calls are not attributed to the endpoint.
    endpoint: answered ? route.endpoint : undefined,
    responseName: answered ? (chosen?.name ?? null) : null,
    responseId: answered ? (chosen?.uid ?? null) : null,
  };
}

/**
 * The mock APIs themselves (/m/{publicId}/...) in mock mode, so the console can send real
 * requests. They answer with the same evaluation as the test drawer: route, enabled, expiry,
 * authentication (presence only), rules, delay and simulated failures. Each answer is recorded
 * for the inspector.
 */
export const mockApiHandlers = [
  http.all("/m/:publicId/*", async ({ request, params }) => {
    const url = new URL(request.url);
    const project = db.state.projects.find((candidate) => candidate.publicId === params.publicId);
    if (!project) {
      return mockError("PROBLEM_DETAILS", 404, "No mock API with this URL", url.pathname);
    }
    const started = performance.now();
    const requestBody = await request.clone().text();
    const { response, endpoint, responseName, responseId } = await answer(request, project);
    const responseBody = await response.clone().text();
    const apiKeyHeaders = [project.auth.apiKeyHeader ?? null, endpoint?.auth?.apiKeyHeader ?? null];
    const sentBody = cutBody(requestBody);
    const receivedBody = cutBody(responseBody);
    inspectorLog.record(
      project.id,
      {
        id: crypto.randomUUID(),
        method: request.method,
        path: url.pathname.slice(`/m/${project.publicId}`.length) || "/",
        query: url.search.slice(1),
        status: response.status,
        durationMs: Math.round(performance.now() - started),
        handledAt: new Date().toISOString(),
        endpointId: endpoint?.id ?? null,
        endpointName: endpoint?.name ?? null,
        responseName: responseName ?? null,
        queryParams: [...url.searchParams.entries()].map(([name, value]) => ({ name, value })),
        requestHeaders: maskedHeaders([...request.headers.entries()], apiKeyHeaders),
        requestBody: sentBody.body,
        requestBodyTruncated: sentBody.truncated,
        responseHeaders: maskedHeaders([...response.headers.entries()], apiKeyHeaders),
        responseBody: receivedBody.body,
        responseBodyTruncated: receivedBody.truncated,
      },
      responseId ?? null,
    );
    return response;
  }),
];
