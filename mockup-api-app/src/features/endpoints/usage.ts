import { useQuery } from "@tanstack/react-query";

/** Requests an endpoint received per day, and how they went, over the last days. */
export interface EndpointUsage {
  endpointId: string;
  /** Requests per day, oldest first, one entry per day of the report. */
  daily: number[];
  requests: number;
  /** Requests answered with a 4xx or 5xx status. */
  errors: number;
  avgLatencyMs: number;
  /** How many times each response answered. */
  responses: { responseId: string; count: number }[];
}

export interface UsageReport {
  /** The days of the report, as ISO dates, oldest first. */
  days: string[];
  endpoints: EndpointUsage[];
}

export const USAGE_DAYS = 7;

function isUsageReport(value: unknown): value is UsageReport {
  return (
    typeof value === "object" &&
    value !== null &&
    "days" in value &&
    "endpoints" in value &&
    Array.isArray(value.days) &&
    Array.isArray(value.endpoints)
  );
}

/**
 * Usage of a project's endpoints over the last days. The server does not record usage yet, so
 * outside mock mode the report is missing and the app shows that there is no data.
 */
export function useProjectUsage(projectId: string) {
  return useQuery({
    queryKey: ["projects", projectId, "usage", USAGE_DAYS],
    enabled: Boolean(projectId),
    staleTime: 60_000,
    retry: false,
    queryFn: async (): Promise<UsageReport | null> => {
      const response = await fetch(`/api/projects/${projectId}/usage?days=${USAGE_DAYS}`, {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) return null;
      const body: unknown = await response.json();
      return isUsageReport(body) ? body : null;
    },
    select: (report) =>
      report
        ? {
            days: report.days,
            byEndpoint: new Map(report.endpoints.map((usage) => [usage.endpointId, usage])),
          }
        : null,
  });
}

/** Share of the requests, as a whole percentage. */
export const share = (part: number, total: number) =>
  total === 0 ? 0 : Math.round((part / total) * 100);

/** Short day names for the report, such as "lun 1 dic", read in UTC like the report dates. */
export function dayLabels(days: string[], locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return days.map((day) => format.format(new Date(`${day}T00:00:00Z`)));
}
