import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { api, request, type Schemas } from "@/lib/api/client";

import { scenarioKeys } from "./api";

export type Sequence = Schemas["ScenarioSequenceResponse"];
export type SequenceRequest = Schemas["ScenarioSequenceRequest"];
export type SequenceStep = Schemas["ScenarioSequenceStep"];

export const MAX_STEPS = 20;
export const MIN_STEP_SECONDS = 5;
export const MAX_STEP_SECONDS = 86_400;

const sequenceKey = (projectId: string) => ["projects", "scenario-sequences", projectId] as const;

/** The project's sequences; while one runs, refreshed often so its step is current. */
export function useSequences(projectId: string | undefined) {
  return useQuery({
    queryKey: sequenceKey(projectId ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/scenario-sequences", {
          params: { path: { projectId: projectId ?? "" } },
        }),
      ),
    enabled: Boolean(projectId),
    refetchInterval: (query) =>
      query.state.data?.some((sequence) => sequence.running) ? 2000 : false,
  });
}

/** The sequence running in the project, if any. */
export function useRunningSequence(projectId: string | undefined) {
  return useSequences(projectId).data?.find((sequence) => sequence.running);
}

/**
 * Keeps the active scenario in step with a running sequence: when the sequence moves to another
 * step, the scenarios are read again. Mounted once, where every project page sees it.
 */
export function useSequenceSync(projectId: string | undefined) {
  const queryClient = useQueryClient();
  const running = useRunningSequence(projectId);
  const position = running?.current
    ? `${running.id}:${running.current.round}:${running.current.step}`
    : "";
  const last = useRef(position);
  useEffect(() => {
    // Each new step makes the scenarios worth reading again.
    if (!projectId || last.current === position) return;
    last.current = position;
    void queryClient.invalidateQueries({ queryKey: scenarioKeys.list(projectId) });
  }, [position, projectId, queryClient]);
}

export function useSaveSequence(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: SequenceRequest }) =>
      id
        ? request(
            api.PUT("/api/projects/{projectId}/scenario-sequences/{id}", {
              params: { path: { projectId, id } },
              body,
            }),
          )
        : request(
            api.POST("/api/projects/{projectId}/scenario-sequences", {
              params: { path: { projectId } },
              body,
            }),
          ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useDeleteSequence(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/scenario-sequences/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

/** Starts a sequence, or stops whichever runs when the id is null. */
export function useRunSequence(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string | null) => {
      if (id === null) {
        await request(
          api.POST("/api/projects/{projectId}/scenario-sequences/stop", {
            params: { path: { projectId } },
          }),
        );
        return null;
      }
      return request(
        api.POST("/api/projects/{projectId}/scenario-sequences/{id}/start", {
          params: { path: { projectId, id } },
        }),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}
