import { delay, http } from "msw";

import { problem } from "../http";
import { currentScenario, SLOW_DELAY_MS } from "../scenarios";
import { authHandlers } from "./auth";
import { endpointHandlers } from "./endpoints";
import { inspectorHandlers } from "./inspector";
import { mockApiHandlers } from "./mock-api";
import { usageHandlers } from "./usage";
import { projectHandlers } from "./projects";
import { resourceRecordHandlers } from "./resource-records";
import { resourceHandlers } from "./resources";
import { streamHandlers } from "./streams";
import { userHandlers } from "./users";
import { webhookHandlers } from "./webhooks";

/**
 * Applies the active scenario before the real handlers run. Returning nothing lets the request
 * continue to the next matching handler.
 */
const scenarioHandler = http.all("/api/*", async ({ request }) => {
  const scenario = currentScenario();
  if (scenario === "slow") {
    await delay(SLOW_DELAY_MS);
  }
  // The session check and sign-in keep working, so the failing screen itself can be seen.
  const { pathname } = new URL(request.url);
  if (scenario === "server-error" && pathname !== "/api/me" && !pathname.startsWith("/api/auth/")) {
    return problem(500, "internal-error", "Internal server error", "Simulated server failure");
  }
  return undefined;
});

export const handlers = [
  scenarioHandler,
  ...authHandlers,
  ...projectHandlers,
  ...endpointHandlers,
  ...resourceRecordHandlers,
  ...resourceHandlers,
  ...streamHandlers,
  ...webhookHandlers,
  ...inspectorHandlers,
  ...usageHandlers,
  ...mockApiHandlers,
  ...userHandlers,
];
