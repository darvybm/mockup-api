import { fakerES_MX as faker } from "@faker-js/faker";

import { db } from "./db";

/** Seconds between simulated requests, at random within this range. */
const MIN_GAP_MS = 2500;
const MAX_GAP_MS = 7000;

const CLIENTS = ["web-app/3.2.0", "ios-app/2.8.1", "android-app/2.8.0", "admin-panel/1.4.2"];
const UNKNOWN_PATHS = ["/health", "/v2/orders", "/favicon.ico", "/api/legacy/users"];

const fill = (template: string) =>
  template.replace(/\{[^}]+\}/g, () => String(faker.number.int({ min: 1, max: 250 })));

function sampleBody() {
  return JSON.stringify({
    name: faker.person.fullName(),
    email: faker.internet.email().toLowerCase(),
    quantity: faker.number.int({ min: 1, max: 12 }),
    note: faker.lorem.sentence(),
  });
}

/** One request a client of this project could send, sometimes a wrong or unauthorized one. */
function nextRequest(projectId: string): { url: string; init: RequestInit } | null {
  const project = db.state.projects.find((candidate) => candidate.id === projectId);
  if (!project) return null;
  const endpoints = db.state.endpoints.filter((endpoint) => endpoint.projectId === projectId);
  const base = `${globalThis.location.origin}/m/${project.publicId}`;
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Client": faker.helpers.arrayElement(CLIENTS),
    "X-Request-Id": faker.string.alphanumeric(12),
  };

  // Calls to paths the project does not have.
  if (endpoints.length === 0 || faker.number.float() < 0.1) {
    return { url: base + faker.helpers.arrayElement(UNKNOWN_PATHS), init: { headers } };
  }

  const endpoint = faker.helpers.arrayElement(endpoints);
  // Most clients send the credentials; a few forget them.
  if (faker.number.float() < 0.85) {
    if (project.auth.type === "API_KEY") {
      headers[project.auth.apiKeyHeader ?? "X-API-Key"] = faker.string.alphanumeric(32);
    } else if (project.auth.type === "BEARER") {
      headers.Authorization = `Bearer ${faker.string.alphanumeric(48)}`;
    } else if (project.auth.type === "BASIC") {
      headers.Authorization = `Basic ${btoa(`${faker.internet.username()}:${faker.internet.password()}`)}`;
    }
  }
  const query =
    endpoint.method === "GET" && !endpoint.pathTemplate.includes("{") && faker.number.float() < 0.6
      ? `?page=${faker.number.int({ min: 1, max: 5 })}&size=${faker.helpers.arrayElement([10, 20, 50])}`
      : "";
  const hasBody = endpoint.method !== "GET" && endpoint.method !== "DELETE";
  if (hasBody) headers["Content-Type"] = "application/json";
  return {
    url: base + fill(endpoint.pathTemplate) + query,
    init: { method: endpoint.method, headers, body: hasBody ? sampleBody() : undefined },
  };
}

/**
 * While an inspector is open in mock mode, its project receives simulated traffic: varied calls
 * to its endpoints, unknown paths and missing credentials, as real clients would send. They go
 * through the mock API like any other request, so they are recorded the same way.
 */
export function simulateTraffic(projectId: string, signal: AbortSignal) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    timer = setTimeout(
      () => {
        const request = nextRequest(projectId);
        if (request) void fetch(request.url, request.init).catch(() => undefined);
        schedule();
      },
      faker.number.int({ min: MIN_GAP_MS, max: MAX_GAP_MS }),
    );
  };
  schedule();
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
}
