export const TIME_RANGES = ["all", "15m", "1h", "24h", "custom"] as const;
export type TimeRange = (typeof TIME_RANGES)[number];

const RANGE_MINUTES: Record<Exclude<TimeRange, "all" | "custom">, number> = {
  "15m": 15,
  "1h": 60,
  "24h": 24 * 60,
};

/** Endpoint filter value for requests no endpoint answered (404, 405 and other engine errors). */
export const UNMATCHED = "unmatched";

/** The filters the server applies: time, endpoint, response and text. */
export interface InspectorFilters {
  range: TimeRange;
  /** Custom range, as datetime-local values ("2026-12-07T09:30"); empty when open. */
  from: string;
  to: string;
  /** An endpoint id, UNMATCHED or null for every request. */
  endpointId: string | null;
  responseId: string | null;
  text: string;
}

export const NO_FILTERS: InspectorFilters = {
  range: "all",
  from: "",
  to: "",
  endpointId: null,
  responseId: null,
  text: "",
};

const toInstant = (local: string) => (local ? new Date(local).toISOString() : undefined);

/** The list request's query, with relative ranges resolved against `now`. */
export function toQuery(filters: InspectorFilters, now: number) {
  const relative = filters.range === "all" || filters.range === "custom" ? null : filters.range;
  return {
    from: relative
      ? new Date(now - RANGE_MINUTES[relative] * 60_000).toISOString()
      : filters.range === "custom"
        ? toInstant(filters.from)
        : undefined,
    to: filters.range === "custom" ? toInstant(filters.to) : undefined,
    endpointId:
      filters.endpointId && filters.endpointId !== UNMATCHED ? filters.endpointId : undefined,
    unmatched: filters.endpointId === UNMATCHED ? true : undefined,
    responseId: filters.responseId ?? undefined,
    text: filters.text.trim() || undefined,
  };
}

/**
 * Whether a request that just arrived belongs to the list as it is: true when only a relative
 * time range applies. Otherwise only the server can tell, and the list is fetched again.
 */
export const acceptsLiveRequests = (filters: InspectorFilters) =>
  filters.range !== "custom" &&
  filters.endpointId === null &&
  filters.responseId === null &&
  !filters.text.trim();

const pad = (value: number) => String(value).padStart(2, "0");

/** An instant as a datetime-local value, in local time and to the minute. */
export function toLocalInput(ms: number) {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The shortest window the timeline shows, so a few requests do not fill it edge to edge. */
const MIN_WINDOW_MS = 15 * 60_000;

/**
 * The span the timeline covers: the relative range up to now, the custom range (open ends
 * taken from the requests), or for every request from the oldest one shown.
 */
export function timelineWindow(
  filters: InspectorFilters,
  handledAt: string[],
  now: number,
): { from: number; to: number } {
  const relative = filters.range === "all" || filters.range === "custom" ? null : filters.range;
  if (relative) return { from: now - RANGE_MINUTES[relative] * 60_000, to: now };
  const oldest = handledAt.length > 0 ? Math.min(...handledAt.map(Date.parse)) : now;
  const to = filters.range === "custom" && filters.to ? Date.parse(filters.to) : now;
  const from =
    filters.range === "custom" && filters.from
      ? Date.parse(filters.from)
      : Math.min(oldest, to - MIN_WINDOW_MS);
  return { from, to: Math.max(to, from + 60_000) };
}

/** Filters set in the panel, for the count on its button. */
export const panelFilterCount = (filters: InspectorFilters) =>
  (filters.range === "custom" ? 1 : 0) +
  (filters.endpointId === null ? 0 : 1) +
  (filters.responseId === null ? 0 : 1);

/** Endpoint label for selects and chips: "GET /books/{id}". */
export const endpointLabel = (endpoint: { method: string; pathTemplate: string }) =>
  `${endpoint.method} ${endpoint.pathTemplate}`;
