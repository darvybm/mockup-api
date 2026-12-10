import type { Schemas } from "@/lib/api/client";

type RequestLog = Schemas["RequestLogResponse"];
type RequestLogSummary = Schemas["RequestLogSummaryResponse"];

/** Same limits as the server: the latest 500 per project, bodies cut to 64 KB. */
const KEEP = 500;
const MAX_BODY_CHARS = 64 * 1024;
const MASK = "••••";
const CREDENTIAL_HEADERS = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "set-cookie",
]);
const CREDENTIAL_HINTS = ["key", "token", "secret", "password", "session"];

type Listener = (projectId: string, request: RequestLogSummary) => void;

interface Entry {
  log: RequestLog;
  responseId: string | null;
}

/** Same criteria as the server's list filter; every one is optional. */
export interface LogFilter {
  from?: string | null;
  to?: string | null;
  endpointId?: string | null;
  unmatched?: boolean;
  responseId?: string | null;
  text?: string | null;
}

function matches({ log, responseId }: Entry, filter: LogFilter) {
  const at = Date.parse(log.handledAt);
  if (filter.from && at < Date.parse(filter.from)) return false;
  if (filter.to && at >= Date.parse(filter.to)) return false;
  if (filter.unmatched) {
    if (log.endpointId !== null) return false;
  } else if (filter.endpointId && log.endpointId !== filter.endpointId) return false;
  if (filter.responseId && responseId !== filter.responseId) return false;
  const text = filter.text?.trim().toLowerCase();
  if (text) {
    const haystack = [
      log.path,
      log.query,
      ...log.requestHeaders.flatMap((pair) => [pair.name, pair.value]),
      log.requestBody ?? "",
      ...log.responseHeaders.flatMap((pair) => [pair.name, pair.value]),
      log.responseBody ?? "",
    ]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(text)) return false;
  }
  return true;
}

const STORAGE_KEY = "mockupapi:mock-inspector";

/** Saved logs, so they survive reloads like the server's; unreadable data starts empty. */
function load(): Map<string, Entry[]> {
  try {
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return new Map();
    // Written by save() below from the same Entry shape.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return new Map(Object.entries(saved as Record<string, Entry[]>));
  } catch {
    return new Map();
  }
}

/** Saves the logs; when the browser storage is full, keeps fewer of the oldest ones. */
function save() {
  let keep = KEEP;
  while (keep > 0) {
    try {
      const trimmed = Object.fromEntries(
        [...logs].map(([projectId, entries]) => [projectId, entries.slice(0, keep)]),
      );
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return;
    } catch {
      keep = Math.floor(keep / 2);
    }
  }
}

const logs = load();
const listeners = new Set<Listener>();

export function summaryOf(log: RequestLog): RequestLogSummary {
  return {
    id: log.id,
    method: log.method,
    path: log.path,
    query: log.query,
    status: log.status,
    durationMs: log.durationMs,
    handledAt: log.handledAt,
    endpointId: log.endpointId,
    endpointName: log.endpointName,
    responseName: log.responseName,
  };
}

/** Keeps the scheme ("Bearer") and the last 4 characters of long values, as the server. */
function mask(value: string) {
  const space = value.indexOf(" ");
  const scheme = space > 0 ? value.slice(0, space + 1) : "";
  const secret = space > 0 ? value.slice(space + 1) : value;
  return secret.length < 12 ? `${scheme}${MASK}` : `${scheme}${MASK}${secret.slice(-4)}`;
}

export function maskedHeaders(headers: [string, string][], apiKeyHeaders: (string | null)[]) {
  const secrets = new Set([
    ...CREDENTIAL_HEADERS,
    ...apiKeyHeaders.filter((name) => name !== null).map((name) => name.toLowerCase()),
  ]);
  return headers.map(([name, value]) => {
    const lower = name.toLowerCase();
    const secret = secrets.has(lower) || CREDENTIAL_HINTS.some((hint) => lower.includes(hint));
    return { name, value: secret ? mask(value) : value };
  });
}

export const cutBody = (body: string | null) => ({
  body: body && body.length > MAX_BODY_CHARS ? body.slice(0, MAX_BODY_CHARS) : body || null,
  truncated: body !== null && body.length > MAX_BODY_CHARS,
});

/** Each browser tab runs its own mock: records made in one tab reach the others here. */
const channel =
  typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("mockupapi:inspector");

type ChannelMessage =
  { kind: "record"; projectId: string; entry: Entry } | { kind: "clear"; projectId: string };

function add(projectId: string, entry: Entry) {
  const entries = logs.get(projectId) ?? [];
  if (entries.some(({ log }) => log.id === entry.log.id)) return;
  logs.set(projectId, [entry, ...entries].slice(0, KEEP));
  for (const listener of listeners) listener(projectId, summaryOf(entry.log));
}

channel?.addEventListener("message", (event: MessageEvent<ChannelMessage>) => {
  const message = event.data;
  if (message.kind === "record") add(message.projectId, message.entry);
  else logs.delete(message.projectId);
});

/**
 * The inspector in mock mode: the requests answered by the mock APIs in this browser, saved to
 * localStorage like the rest of the mock data and shared with the other open tabs.
 */
export const inspectorLog = {
  record(projectId: string, log: RequestLog, responseId: string | null) {
    const entry = { log, responseId };
    add(projectId, entry);
    save();
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
    channel?.postMessage({ kind: "record", projectId, entry } satisfies ChannelMessage);
  },
  list: (projectId: string, filter: LogFilter = {}) =>
    (logs.get(projectId) ?? [])
      .filter((entry) => matches(entry, filter))
      .map(({ log }) => summaryOf(log)),
  get: (projectId: string, id: string) =>
    logs.get(projectId)?.find(({ log }) => log.id === id)?.log,
  clear(projectId: string) {
    logs.delete(projectId);
    save();
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a BroadcastChannel has no target origin
    channel?.postMessage({ kind: "clear", projectId } satisfies ChannelMessage);
  },
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
