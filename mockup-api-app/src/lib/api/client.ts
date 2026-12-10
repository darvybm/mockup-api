import createClient, { type Middleware } from "openapi-fetch";

import { ApiError } from "./api-error";
import type { components, paths } from "./schema";

export type Schemas = components["schemas"];

/** Cookie and header names of the server's CSRF protection (Spring Security defaults). */
export const CSRF_COOKIE = "XSRF-TOKEN";
export const CSRF_HEADER = "X-XSRF-TOKEN";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);

export function readCookie(name: string): string | undefined {
  const prefix = `${name}=`;
  const entry = document.cookie.split("; ").find((cookie) => cookie.startsWith(prefix));
  return entry === undefined ? undefined : decodeURIComponent(entry.slice(prefix.length));
}

/**
 * Copies the CSRF cookie into the request header on unsafe methods. The server sets the cookie on
 * every API response, and only pages on this origin can read it.
 */
const csrfMiddleware: Middleware = {
  onRequest({ request: outgoing }) {
    if (SAFE_METHODS.has(outgoing.method)) {
      return undefined;
    }
    const token = readCookie(CSRF_COOKIE);
    if (token !== undefined) {
      outgoing.headers.set(CSRF_HEADER, token);
    }
    return outgoing;
  },
};

/**
 * Typed client for the server API. The app and the API share an origin (the Vite proxy in
 * development, the Cloudflare Worker in production), so the session cookie travels on its own.
 */
export const api = createClient<paths>({
  baseUrl: globalThis.location.origin,
  credentials: "same-origin",
  // Resolved on each call rather than captured once, so test tools that patch fetch see it.
  fetch: (outgoing) => globalThis.fetch(outgoing),
});

api.use(csrfMiddleware);

interface ClientResult<T> {
  data?: T;
  error?: unknown;
  response: Response;
}

/**
 * Awaits an API call and returns its data, or throws an {@link ApiError} built from the problem
 * details when the server answers with an error or cannot be reached.
 */
export async function request<T>(call: Promise<ClientResult<T>>): Promise<T> {
  return (await requestWithResponse(call)).data;
}

/** Like {@link request}, also giving the response, for calls whose headers carry something. */
export async function requestWithResponse<T>(
  call: Promise<ClientResult<T>>,
): Promise<{ data: T; response: Response }> {
  let result: ClientResult<T>;
  try {
    result = await call;
  } catch (cause) {
    throw ApiError.network(cause);
  }
  if (!result.response.ok) {
    throw ApiError.fromResponse(result.response, result.error);
  }
  // openapi-fetch leaves `data` undefined only for responses without a body (204), whose
  // operations declare no content, so callers never read it.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return { data: result.data as T, response: result.response };
}
