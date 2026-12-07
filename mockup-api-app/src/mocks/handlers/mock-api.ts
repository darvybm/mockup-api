import { delay, http, HttpResponse } from "msw";

import { fromDetail } from "@/features/endpoints/editor/endpoint-form";
import { errorBody, simulate } from "@/features/endpoints/editor/simulate";
import { findRoute } from "@/features/endpoints/route-match";

import { db } from "../db";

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
export const mockApiHandlers = [
  http.all("/m/:publicId/*", async ({ request, params }) => {
    const url = new URL(request.url);
    const project = db.state.projects.find((candidate) => candidate.publicId === params.publicId);
    if (!project) {
      return mockError("PROBLEM_DETAILS", 404, "No mock API with this URL", url.pathname);
    }
    const format = project.settings.errorFormat;
    const path = url.pathname.slice(`/m/${project.publicId}`.length) || "/";
    const endpoints = db.state.endpoints.filter((endpoint) => endpoint.projectId === project.id);
    const route = findRoute(endpoints, request.method, path);
    if (route.kind === "none") {
      return mockError(format, 404, "No endpoint matches this path", url.pathname);
    }
    if (route.kind === "wrongMethod") {
      return mockError(format, 405, "Method not allowed for this path", url.pathname, {
        Allow: route.allow.join(", "),
      });
    }

    const outcome = simulate(
      fromDetail(route.endpoint),
      {
        params: route.params,
        query: [...url.searchParams.entries()],
        headers: [...request.headers.entries()],
        body: await request.text(),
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
    return new HttpResponse(request.method === "HEAD" ? null : outcome.body || null, {
      status: outcome.status,
      headers: outcome.headers,
    });
  }),
];
