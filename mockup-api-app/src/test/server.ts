import { HttpResponse } from "msw";
import { setupServer } from "msw/node";

/** Fake API for tests. Each test registers the answers it needs with `server.use(...)`. */
export const server = setupServer();

const PROBLEM_BASE = "https://mockupapi.darvybm.com/problems/";

/** RFC 9457 error response shaped like the ones the Spring Boot server sends. */
export function problem(
  status: number,
  type: string,
  extra: {
    title?: string;
    detail?: string;
    errors?: Array<{ field: string; message: string }>;
  } = {},
) {
  return HttpResponse.json(
    { type: `${PROBLEM_BASE}${type}`, title: extra.title ?? type, status, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}
