import { delay, http, HttpResponse } from "msw";

import { fromDetail } from "@/features/endpoints/editor/endpoint-form";
import { errorBody, simulate } from "@/features/endpoints/editor/simulate";
import { findRoute } from "@/features/endpoints/route-match";

import { db } from "../db";
import { cutBody, inspectorLog, maskedHeaders } from "../inspector-log";
import type { Endpoint, StoredProject } from "../types";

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

async function answer(request: Request, project: StoredProject): Promise<Answer> {
  const url = new URL(request.url);
  const format = project.settings.errorFormat;
  const path = url.pathname.slice(`/m/${project.publicId}`.length) || "/";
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
  const outcome = simulate(
    values,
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
  const chosen =
    outcome.responseIndex === undefined ? undefined : values.responses[outcome.responseIndex];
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
