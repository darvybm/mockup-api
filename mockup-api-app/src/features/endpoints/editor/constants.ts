/** Status codes offered in the editor, with their standard reason phrase. */
export const STATUS_CODES: ReadonlyArray<[code: number, reason: string]> = [
  [200, "OK"],
  [201, "Created"],
  [202, "Accepted"],
  [204, "No Content"],
  [301, "Moved Permanently"],
  [302, "Found"],
  [304, "Not Modified"],
  [400, "Bad Request"],
  [401, "Unauthorized"],
  [403, "Forbidden"],
  [404, "Not Found"],
  [405, "Method Not Allowed"],
  [408, "Request Timeout"],
  [409, "Conflict"],
  [410, "Gone"],
  [415, "Unsupported Media Type"],
  [422, "Unprocessable Content"],
  [429, "Too Many Requests"],
  [500, "Internal Server Error"],
  [501, "Not Implemented"],
  [502, "Bad Gateway"],
  [503, "Service Unavailable"],
  [504, "Gateway Timeout"],
];

/** Codes that make sense for simulated failures. */
export const FAILURE_CODES = [500, 502, 503, 504, 429, 408] as const;

export const CONTENT_TYPES = [
  "application/json",
  "text/plain",
  "text/html",
  "application/xml",
  "text/csv",
  "application/problem+json",
] as const;

/** Tone of a status code: 2xx success, 3xx neutral, 4xx warning, 5xx danger. */
export function statusTone(code: number): string {
  if (code >= 500) return "bg-danger/12 text-danger";
  if (code >= 400) return "bg-warning/15 text-warning";
  if (code >= 300) return "bg-subtle text-fg-muted";
  return "bg-success/12 text-success";
}

/** The color of a status code alone, for places that show it as plain text. */
export function statusText(code: number): string {
  if (code >= 500) return "text-danger";
  if (code >= 400) return "text-warning";
  if (code >= 300) return "text-fg-muted";
  return "text-success";
}

export const reasonOf = (code: number) =>
  STATUS_CODES.find(([candidate]) => candidate === code)?.[1] ?? "";
