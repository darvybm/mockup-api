import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import { notFound, sessionUser, unauthorized } from "../http";
import { inspectorLog } from "../inspector-log";
import type { StoredProject } from "../types";
import { sharedSet } from "./docs";
import { ownedProject } from "./projects";

/*
 * A project's overview: its traffic over the last day, by hour, and what its other screens do
 * not carry. The traffic adds the requests the mock really answered to a sample volume that
 * follows the endpoints' own usage, so a new project shows only what it really received.
 */

const HOUR = 3_600_000;

/** A small seeded random generator, so the sample traffic is the same on every visit. */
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

/** More traffic in working hours, little at night. */
const dayCurve = (hour: number) => 0.25 + 0.75 * Math.max(0, Math.sin(((hour - 6) / 16) * Math.PI));

function overviewOf(project: StoredProject): Schemas["ProjectOverviewResponse"] {
  const now = Date.now();
  const start = Math.floor(now / HOUR) * HOUR - 23 * HOUR;
  const hours = Array.from({ length: 24 }, (_, index) => start + index * HOUR);
  const ok = hours.map(() => 0);
  const errors = hours.map(() => 0);
  const latencies: number[] = [];

  // Sample volume: only for projects that have endpoints enabled, as their usage suggests.
  const enabled = db.state.endpoints.filter(
    (endpoint) => endpoint.projectId === project.id && endpoint.enabled,
  );
  if (enabled.length > 0) {
    const random = seeded(`${project.id}:${new Date(start).toISOString().slice(0, 13)}`);
    const perHour = 8 + enabled.length * 6;
    hours.forEach((at, index) => {
      const volume = Math.round(
        perHour * dayCurve(new Date(at).getHours()) * (0.7 + random() * 0.6),
      );
      const failed = Math.round(volume * (0.01 + random() * 0.04));
      ok[index] = volume - failed;
      errors[index] = failed;
      for (let n = 0; n < Math.min(volume, 6); n += 1) latencies.push(20 + random() * 140);
    });
  }

  // The requests the mock really answered.
  const logs = inspectorLog.list(project.id);
  for (const log of logs) {
    const index = Math.floor((Date.parse(log.handledAt) - start) / HOUR);
    if (index < 0 || index > 23) continue;
    if (log.status >= 400) errors[index] = (errors[index] ?? 0) + 1;
    else ok[index] = (ok[index] ?? 0) + 1;
    latencies.push(log.durationMs);
  }

  const sorted = latencies.toSorted((a, b) => a - b);
  const p95 =
    sorted.length > 0
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]
      : null;
  return {
    hours: hours.map((at) => new Date(at).toISOString()),
    ok,
    errors,
    p95LatencyMs: p95 === null || p95 === undefined ? null : Math.round(p95),
    docsShared: sharedSet().has(project.id),
    hasRequests: logs.length > 0,
  };
}

export const overviewHandlers = [
  http.get("/api/projects/:projectId/overview", ({ params }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const project = ownedProject(user, params.projectId);
    if (!project) return notFound("Project");
    return HttpResponse.json(overviewOf(project));
  }),
];
