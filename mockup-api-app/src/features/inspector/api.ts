import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api, request, type Schemas } from "@/lib/api/client";

import { acceptsLiveRequests, toQuery, type InspectorFilters } from "./inspector-filters";

export type RequestLogSummary = Schemas["RequestLogSummaryResponse"];
export type RequestLog = Schemas["RequestLogResponse"];

/** The server keeps the latest 500 requests of each project. */
const KEEP = 500;

export const inspectorKeys = {
  lists: (projectId: string) => ["inspector", projectId, "list"] as const,
  list: (projectId: string, filters: InspectorFilters) =>
    ["inspector", projectId, "list", filters] as const,
  detail: (projectId: string, logId: string) => ["inspector", projectId, "detail", logId] as const,
};

export function useRequestLogs(projectId: string, filters: InspectorFilters) {
  return useQuery({
    queryKey: inspectorKeys.list(projectId, filters),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/requests", {
          params: { path: { projectId }, query: toQuery(filters, Date.now()) },
        }),
      ),
    // Keep the current list on screen while a new filter loads.
    placeholderData: keepPreviousData,
  });
}

export function useRequestLog(projectId: string, logId: string | null) {
  return useQuery({
    queryKey: inspectorKeys.detail(projectId, logId ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/requests/{logId}", {
          params: { path: { projectId, logId: logId ?? "" } },
        }),
      ),
    enabled: logId !== null,
    // A recorded request never changes.
    staleTime: Infinity,
  });
}

export function useClearRequestLogs(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        api.DELETE("/api/projects/{projectId}/requests", { params: { path: { projectId } } }),
      ),
    onSuccess: () => {
      queryClient.setQueriesData<RequestLogSummary[]>(
        { queryKey: inspectorKeys.lists(projectId) },
        [],
      );
      queryClient.removeQueries({ queryKey: ["inspector", projectId, "detail"] });
      void queryClient.invalidateQueries({ queryKey: inspectorKeys.lists(projectId) });
    },
  });
}

const isFilters = (value: unknown): value is InspectorFilters =>
  typeof value === "object" && value !== null && "range" in value && "text" in value;

function isSummary(value: unknown): value is RequestLogSummary {
  if (typeof value !== "object" || value === null) return false;
  const candidate: Record<string, unknown> = { ...value };
  return (
    typeof candidate.id === "string" &&
    typeof candidate.method === "string" &&
    typeof candidate.path === "string" &&
    typeof candidate.status === "number" &&
    typeof candidate.handledAt === "string"
  );
}

export type StreamState = "connecting" | "live" | "offline";

/** New requests are applied together at most this often, so a burst renders once. */
const FLUSH_MS = 250;
/** Lists only the server can filter are fetched again at most this often. */
const REFETCH_MS = 2000;
/** Batches up to this size slide in; larger ones appear without animation. */
const ANIMATED_BATCH = 5;

export interface InspectorStream {
  state: StreamState;
  /** Ids of the requests that just arrived in a small batch, to animate their entry. */
  fresh: ReadonlySet<string>;
}

/**
 * Follows the project's new requests over Server-Sent Events. Requests are buffered and added
 * to the top of the cached lists in batches; lists filtered by the server are fetched again,
 * throttled. The browser reconnects on its own after a dropped connection.
 */
export function useInspectorStream(projectId: string): InspectorStream {
  const queryClient = useQueryClient();
  const [state, setState] = useState<StreamState>("connecting");
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    const source = new EventSource(`/api/projects/${projectId}/requests/stream`);
    let buffer: RequestLogSummary[] = [];
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    let refetchTimer: ReturnType<typeof setTimeout> | undefined;
    let lastRefetch = 0;

    const refetchFiltered = () => {
      const run = () => {
        lastRefetch = Date.now();
        refetchTimer = undefined;
        void queryClient.invalidateQueries({
          queryKey: inspectorKeys.lists(projectId),
          predicate: (query) => {
            const filters = query.queryKey[3];
            return !isFilters(filters) || !acceptsLiveRequests(filters);
          },
        });
      };
      if (refetchTimer) return;
      const wait = REFETCH_MS - (Date.now() - lastRefetch);
      if (wait <= 0) run();
      else refetchTimer = setTimeout(run, wait);
    };

    const flush = () => {
      flushTimer = undefined;
      // Newest first, as the list.
      const batch = buffer.toReversed();
      buffer = [];
      const ids = new Set(batch.map((item) => item.id));
      for (const query of queryClient
        .getQueryCache()
        .findAll({ queryKey: inspectorKeys.lists(projectId) })) {
        const filters = query.queryKey[3];
        if (isFilters(filters) && acceptsLiveRequests(filters)) {
          queryClient.setQueryData<RequestLogSummary[]>(query.queryKey, (current) =>
            [...batch, ...(current ?? []).filter((item) => !ids.has(item.id))].slice(0, KEEP),
          );
        }
      }
      refetchFiltered();
      setFresh(batch.length <= ANIMATED_BATCH ? ids : new Set());
    };

    source.addEventListener("open", () => setState("live"));
    source.addEventListener("error", () =>
      setState(source.readyState === EventSource.CLOSED ? "offline" : "connecting"),
    );
    source.addEventListener("request", (event) => {
      let data: unknown;
      try {
        data = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!isSummary(data)) return;
      buffer.push(data);
      flushTimer ??= setTimeout(flush, FLUSH_MS);
    });
    return () => {
      source.close();
      clearTimeout(flushTimer);
      clearTimeout(refetchTimer);
    };
  }, [projectId, queryClient]);

  return { state, fresh };
}
