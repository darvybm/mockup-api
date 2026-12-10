import { http, HttpResponse } from "msw";

import type { EndpointUsage, UsageReport } from "@/features/endpoints/usage";

import { db } from "../db";
import { notFound, sessionUser, unauthorized } from "../http";
import type { Endpoint } from "../types";
import { ownedProject } from "./projects";

const DAY = 86_400_000;

/** A small seeded random generator, so each endpoint always shows the same sample usage. */
function seeded(text: string) {
  let state = 2_166_136_261;
  for (const char of text) state = Math.imul(state ^ char.charCodeAt(0), 16_777_619);
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2_246_822_507);
    state = Math.imul(state ^ (state >>> 13), 3_266_489_909);
    state ^= state >>> 16;
    return (state >>> 0) / 4_294_967_296;
  };
}

/**
 * Sample usage for an endpoint: a base volume with a weekly rhythm and some noise, nothing after
 * it expired or while it is disabled, and the requests split among its responses.
 */
function sampleUsage(endpoint: Endpoint, days: number[]): EndpointUsage {
  const random = seeded(endpoint.id);
  const base = 20 + Math.floor(random() * 260);
  const expiry = endpoint.expiresAt ? Date.parse(endpoint.expiresAt) : Infinity;
  const daily = days.map((day, index) => {
    if (day > expiry) return 0;
    if (!endpoint.enabled && index >= days.length - 3) return 0;
    const weekday = new Date(day).getUTCDay();
    const rhythm = weekday === 0 || weekday === 6 ? 0.55 : 1;
    const growth = 0.8 + (index / days.length) * 0.4;
    return Math.max(0, Math.round(base * rhythm * growth * (0.75 + random() * 0.5)));
  });
  const requests = daily.reduce((sum, count) => sum + count, 0);

  // The default response takes most of the traffic; conditional ones a smaller, varied share.
  const weights = endpoint.responses.map((response) =>
    response.defaultResponse ? 6 + random() * 4 : 0.4 + random() * 1.6,
  );
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  let assigned = 0;
  const responses = endpoint.responses.map((response, index) => {
    const count =
      index === endpoint.responses.length - 1
        ? requests - assigned
        : Math.round((requests * (weights[index] ?? 0)) / totalWeight);
    assigned += count;
    return { responseId: response.id, count };
  });

  const errors = endpoint.responses.reduce((sum, response, index) => {
    const count = responses[index]?.count ?? 0;
    const failed = Math.round((count * response.failureRate) / 100);
    return sum + (response.statusCode >= 400 ? count : failed);
  }, 0);
  const latency = endpoint.responses.reduce(
    (sum, response, index) =>
      sum +
      ((response.delayMinMs + response.delayMaxMs) / 2 || 12) * (responses[index]?.count ?? 0),
    0,
  );

  return {
    endpointId: endpoint.id,
    daily,
    requests,
    errors,
    avgLatencyMs: requests === 0 ? 0 : Math.round(latency / requests),
    responses,
  };
}

export const usageHandlers = [
  http.get("/api/projects/:projectId/usage", ({ params, request }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const project = ownedProject(user, params.projectId);
    if (!project) return notFound("Project");

    const count = Math.min(
      Math.max(Number(new URL(request.url).searchParams.get("days")) || 7, 1),
      30,
    );
    const today = Date.UTC(
      new Date().getUTCFullYear(),
      new Date().getUTCMonth(),
      new Date().getUTCDate(),
    );
    const days = Array.from({ length: count }, (_, index) => today - (count - 1 - index) * DAY);
    const report: UsageReport = {
      days: days.map((day) => new Date(day).toISOString().slice(0, 10)),
      endpoints: db.state.endpoints
        .filter((endpoint) => endpoint.projectId === project.id)
        .map((endpoint) => sampleUsage(endpoint, days)),
    };
    return HttpResponse.json(report);
  }),
];
