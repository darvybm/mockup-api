import { HttpResponse } from "msw";

import { db } from "./db";
import type { StoredUser } from "./types";

const PROBLEM_BASE = "https://mockupapi.darvybm.com/problems/";

export interface FieldError {
  field: string;
  message: string;
}

/** RFC 9457 error shaped like the ones the Spring Boot server sends. */
export function problem(
  status: number,
  type: string,
  title: string,
  detail?: string,
  errors?: FieldError[],
) {
  return HttpResponse.json(
    { type: `${PROBLEM_BASE}${type}`, title, status, detail, errors },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

export const notFound = (what: string) =>
  problem(404, "not-found", "Resource not found", `${what} was not found`);

export const conflict = (detail: string) => problem(409, "conflict", "Conflict", detail);

export const businessRule = (detail: string) =>
  problem(422, "business-rule-violation", "Business rule violated", detail);

export const noContent = () => new HttpResponse(null, { status: 204 });

export const nowIso = () => new Date().toISOString();

export const newId = () => crypto.randomUUID();

/** Collects field errors and answers 400 when there are any, as bean validation does. */
export class Validator {
  readonly errors: FieldError[] = [];

  required(field: string, value: unknown): this {
    if (value === undefined || value === null || (typeof value === "string" && !value.trim())) {
      this.errors.push({ field, message: "must not be blank" });
    }
    return this;
  }

  maxLength(field: string, value: string | undefined | null, max: number): this {
    if (value && value.length > max) {
      this.errors.push({ field, message: `size must be between 0 and ${max}` });
    }
    return this;
  }

  check(field: string, valid: boolean, message: string): this {
    if (!valid) {
      this.errors.push({ field, message });
    }
    return this;
  }

  response() {
    return this.errors.length === 0
      ? undefined
      : problem(
          400,
          "validation-error",
          "Invalid request",
          `The request contains ${this.errors.length} invalid field(s)`,
          this.errors,
        );
  }
}

/** Reads a JSON body, or returns the 400 answer the server gives for malformed JSON. */
export async function readJson<T>(request: Request): Promise<T | Response> {
  try {
    // The handlers validate every field they use before trusting the body.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return (await request.json()) as T;
  } catch {
    return problem(400, "malformed-request", "Malformed request", "The body is not valid JSON");
  }
}

/**
 * A cookie without an expiry, which the browser drops when it closes: it tells the mock that a
 * session meant to end with the browser is still open, in every tab.
 */
const BROWSER_SESSION_COOKIE = "mockupapi_browser_session";

export function markBrowserSession(open: boolean) {
  if (typeof document === "undefined") return;
  document.cookie = open
    ? `${BROWSER_SESSION_COOKIE}=1; path=/; SameSite=Lax`
    : `${BROWSER_SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}

const browserSessionOpen = () =>
  typeof document !== "undefined" &&
  document.cookie.split("; ").includes(`${BROWSER_SESSION_COOKIE}=1`);

export function sessionUser(): StoredUser | undefined {
  const { sessionUserId, sessionExpiresAt, users } = db.state;
  if (!sessionUserId) return undefined;
  // A remembered session lasts until its date; the other kind, until the browser closes, which
  // the mock tells by a session cookie, gone with the browser.
  const alive = sessionExpiresAt
    ? Date.parse(sessionExpiresAt) > Date.now()
    : browserSessionOpen() || sessionExpiresAt === undefined;
  if (!alive) return undefined;
  return users.find((user) => user.id === sessionUserId && user.enabled);
}

export const unauthorized = () =>
  problem(
    401,
    "unauthorized",
    "Unauthorized",
    "Authentication is required to access this resource",
  );

export const forbidden = () =>
  problem(403, "access-denied", "Access denied", "You are not allowed to perform this action");

/** Spring-style page of `items`, honoring `page`, `size` and `sort=field,direction`. */
export function paginate<T>(
  items: readonly T[],
  url: URL,
  sortable: ReadonlyArray<keyof T & string>,
  defaultSort: { field: keyof T & string; direction: "asc" | "desc" },
) {
  const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);
  const size = Math.min(100, Math.max(1, Number(url.searchParams.get("size") ?? 20) || 20));

  const [requestedField, requestedDirection] = (url.searchParams.get("sort") ?? "").split(",");
  const field = sortable.find((name) => name === requestedField) ?? defaultSort.field;
  const direction =
    requestedDirection === "desc" || requestedDirection === "asc"
      ? requestedDirection
      : field === defaultSort.field
        ? defaultSort.direction
        : "asc";

  const sorted = items.toSorted((left, right) => {
    const order = String(left[field]).localeCompare(String(right[field]), "es", {
      numeric: true,
      sensitivity: "base",
    });
    return direction === "asc" ? order : -order;
  });

  return {
    content: sorted.slice(page * size, page * size + size),
    page,
    size,
    totalElements: sorted.length,
    totalPages: Math.ceil(sorted.length / size),
  };
}
