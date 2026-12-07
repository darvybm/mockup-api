import { useState } from "react";

import { HTTP_METHODS, type HttpMethod } from "@/features/endpoints/api";

/** A query parameter or header: it is sent only while enabled. */
export interface Row {
  name: string;
  value: string;
  enabled: boolean;
}

export type ConsoleAuthType = "NONE" | "API_KEY" | "BEARER" | "BASIC";

/** Credentials the console adds to the request, apart from the headers typed by hand. */
export interface ConsoleAuth {
  type: ConsoleAuthType;
  apiKeyHeader: string;
  apiKeyValue: string;
  token: string;
  username: string;
  password: string;
}

/** A request as the console edits it: the path is relative to the project's mock URL. */
export interface ConsoleRequest {
  method: HttpMethod;
  path: string;
  query: Row[];
  headers: Row[];
  body: string;
  auth: ConsoleAuth;
}

export interface ConsoleResponse {
  status: number;
  statusText: string;
  durationMs: number;
  headers: [string, string][];
  body: string;
  sizeBytes: number;
}

export interface HistoryEntry {
  id: string;
  /** When it was sent, as epoch milliseconds. */
  at: number;
  request: ConsoleRequest;
  /** The status it got, or null when it did not reach the mock. */
  status: number | null;
  durationMs: number | null;
}

export const HISTORY_LIMIT = 50;

export const NO_AUTH: ConsoleAuth = {
  type: "NONE",
  apiKeyHeader: "X-API-Key",
  apiKeyValue: "",
  token: "",
  username: "",
  password: "",
};

export const methodHasBody = (method: HttpMethod) => method !== "GET" && method !== "DELETE";

export const row = (name: string, value: string, enabled = true): Row => ({
  name,
  value,
  enabled,
});

/** The headers a new request starts with, as API clients send them. */
export const defaultHeaders = (method: HttpMethod): Row[] => [
  row("Accept", "application/json"),
  ...(methodHasBody(method) ? [row("Content-Type", "application/json")] : []),
];

/** Typed headers as rows, with the default ones that are missing added first. */
export function withDefaultHeaders(method: HttpMethod, headers: [string, string][]): Row[] {
  const typed = new Set(headers.map(([name]) => name.toLowerCase()));
  return [
    ...defaultHeaders(method).filter((item) => !typed.has(item.name.toLowerCase())),
    ...headers.map(([name, value]) => row(name, value)),
  ];
}

export const EMPTY_REQUEST: ConsoleRequest = {
  method: "GET",
  path: "/",
  query: [],
  headers: defaultHeaders("GET"),
  body: "",
  auth: NO_AUTH,
};

const isRows = (value: unknown): value is Row[] =>
  Array.isArray(value) &&
  value.every((item: unknown) => {
    if (typeof item !== "object" || item === null) return false;
    const candidate: Record<string, unknown> = { ...item };
    return (
      typeof candidate.name === "string" &&
      typeof candidate.value === "string" &&
      typeof candidate.enabled === "boolean"
    );
  });

function isAuth(value: unknown): value is ConsoleAuth {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return (
    ["NONE", "API_KEY", "BEARER", "BASIC"].includes(String(candidate.type)) &&
    ["apiKeyHeader", "apiKeyValue", "token", "username", "password"].every(
      (key) => typeof candidate[key] === "string",
    )
  );
}

export function isConsoleRequest(value: unknown): value is ConsoleRequest {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return (
    HTTP_METHODS.some((method) => method === candidate.method) &&
    typeof candidate.path === "string" &&
    isRows(candidate.query) &&
    isRows(candidate.headers) &&
    typeof candidate.body === "string" &&
    isAuth(candidate.auth)
  );
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return (
    typeof candidate.id === "string" &&
    typeof candidate.at === "number" &&
    isConsoleRequest(candidate.request)
  );
}

const enabledPairs = (rows: Row[]): [string, string][] =>
  rows.filter((item) => item.enabled && item.name.trim()).map((item) => [item.name, item.value]);

/** The path and the enabled query, as typed in the URL bar: "/books?page=2". */
export function urlText(request: ConsoleRequest): string {
  const search = new URLSearchParams(enabledPairs(request.query)).toString();
  return `${request.path}${search ? `?${search}` : ""}`;
}

/**
 * Reads what was typed in the URL bar: the path, and the query as the enabled rows. Disabled
 * rows are kept, after the typed ones.
 */
export function fromUrlText(text: string, request: ConsoleRequest): ConsoleRequest {
  const [path = "", search] = text.split(/\?(.*)/s);
  if (search === undefined && !text.includes("?")) {
    return { ...request, path, query: request.query.filter((item) => !item.enabled) };
  }
  const typed = [...new URLSearchParams(search ?? "").entries()].map(([name, value]) =>
    row(name, value),
  );
  return { ...request, path, query: [...typed, ...request.query.filter((item) => !item.enabled)] };
}

/** The header that carries the credentials of the auth tab, if any. */
export function authHeader(auth: ConsoleAuth): [string, string] | null {
  switch (auth.type) {
    case "API_KEY":
      return auth.apiKeyHeader.trim() ? [auth.apiKeyHeader.trim(), auth.apiKeyValue] : null;
    case "BEARER":
      return ["Authorization", `Bearer ${auth.token}`];
    case "BASIC":
      return [
        "Authorization",
        `Basic ${btoa(String.fromCodePoint(...new TextEncoder().encode(`${auth.username}:${auth.password}`)))}`,
      ];
    default:
      return null;
  }
}

/** Everything that is sent: URL relative to the app, headers (with the auth one) and body. */
export function outgoing(publicId: string, request: ConsoleRequest) {
  const path = request.path.startsWith("/") ? request.path : `/${request.path}`;
  const search = new URLSearchParams(enabledPairs(request.query)).toString();
  const headers = enabledPairs(request.headers);
  const credentials = authHeader(request.auth);
  if (credentials) headers.push(credentials);
  return {
    method: request.method,
    url: `/m/${publicId}${path}${search ? `?${search}` : ""}`,
    headers,
    body: methodHasBody(request.method) && request.body.trim() ? request.body : undefined,
  };
}

export type Outgoing = ReturnType<typeof outgoing>;

const storageKey = (projectId: string) => `mockupapi:console:v2:${projectId}`;

function readHistory(projectId: string): HistoryEntry[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(storageKey(projectId)) ?? "[]");
    return Array.isArray(stored) ? stored.filter(isHistoryEntry) : [];
  } catch {
    return [];
  }
}

/** The requests sent from the console, newest first, kept in this browser for each project. */
export function useConsoleHistory(projectId: string) {
  const [entries, setEntries] = useState(() => readHistory(projectId));
  const save = (next: HistoryEntry[]) => {
    setEntries(next);
    try {
      localStorage.setItem(storageKey(projectId), JSON.stringify(next));
    } catch {
      // A full or blocked storage only loses the history, not the request.
    }
  };
  return {
    entries,
    add: (entry: Omit<HistoryEntry, "id" | "at">) => {
      const saved = { ...entry, id: crypto.randomUUID(), at: Date.now() };
      save([saved, ...entries].slice(0, HISTORY_LIMIT));
      return saved.id;
    },
    clear: () => save([]),
  };
}
