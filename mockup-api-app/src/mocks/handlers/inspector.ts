import { http, HttpResponse, sse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { noContent, notFound, sessionUser, unauthorized } from "../http";
import { inspectorLog } from "../inspector-log";
import { simulateTraffic } from "../inspector-traffic";
import { ownedProject } from "./projects";

function context(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) {
    return unauthorized();
  }
  return ownedProject(user, projectId) ?? notFound("Project");
}

export const inspectorHandlers = [
  // Before the detail route, which would take "stream" for an id.
  sse<{ request: string }>(
    "/api/projects/:projectId/requests/stream",
    ({ client, params, request }) => {
      const project = context(params.projectId);
      if (project instanceof Response) {
        client.error();
        return;
      }
      const unsubscribe = inspectorLog.subscribe((projectId, summary) => {
        if (projectId !== project.id) return;
        try {
          client.send({ event: "request", data: JSON.stringify(summary) });
        } catch {
          // The inspector closed the connection.
          unsubscribe();
        }
      });
      request.signal.addEventListener("abort", unsubscribe, { once: true });
      simulateTraffic(project.id, request.signal);
    },
  ),

  http.get("/api/projects/:projectId/requests", ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const search = new URL(request.url).searchParams;
    return HttpResponse.json<Schemas["RequestLogSummaryResponse"][]>(
      inspectorLog.list(project.id, {
        from: search.get("from"),
        to: search.get("to"),
        endpointId: search.get("endpointId"),
        unmatched: search.get("unmatched") === "true",
        responseId: search.get("responseId"),
        text: search.get("text"),
      }),
    );
  }),

  http.get("/api/projects/:projectId/requests/:logId", ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const log = inspectorLog.get(project.id, String(params.logId));
    return log ? HttpResponse.json(log) : notFound("Request");
  }),

  http.delete("/api/projects/:projectId/requests", ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    inspectorLog.clear(project.id);
    return noContent();
  }),
];
