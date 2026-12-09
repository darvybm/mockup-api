import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type StreamSummary = Schemas["StreamSummaryResponse"];
export type StreamStatus = Schemas["StreamStatus"];
export type StreamRequest = Schemas["StreamRequest"];
export type StreamDetail = Schemas["StreamDetailResponse"];
export type StreamSchema = Schemas["StreamUpdateRequest"];
export type StreamRhythm = Schemas["StreamRhythm"];
export type StreamClient = Schemas["StreamClientResponse"];
export type StreamClientDetail = Schemas["StreamClientDetailResponse"];
export type StreamRecording = Schemas["StreamRecording"];
export type StreamReplay = Schemas["StreamReplay"];
export type ReplayFile = Schemas["StreamReplayFileResponse"];

export const streamKeys = {
  list: (projectId: string) => ["projects", "streams", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "streams", projectId, id] as const,
  clients: (projectId: string, id: string) =>
    ["projects", "streams", projectId, id, "clients"] as const,
  recordings: (projectId: string, id: string) =>
    ["projects", "streams", projectId, id, "recordings"] as const,
};

/** Most events a recording keeps, and how long it may run. */
export const RECORDING_MAX_EVENTS = 10_000;
export const RECORDING_MAX_SECONDS = 5 * 60;
/** Recordings a stream keeps; starting another drops the oldest. */
export const RECORDINGS_KEPT = 10;

/** A project's data streams. */
export function useStreams(projectId: string) {
  return useQuery({
    queryKey: streamKeys.list(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/streams", { params: { path: { projectId } } })),
  });
}

/** A stream with the fields of its events. */
export function useStream(projectId: string, id: string) {
  return useQuery({
    queryKey: streamKeys.detail(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/streams/{id}", { params: { path: { projectId, id } } }),
      ),
  });
}

/** Saves a stream's settings and what its events carry; the list and the page show it at once. */
export function useUpdateStreamSchema(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StreamSchema) =>
      request(
        api.PUT("/api/projects/{projectId}/streams/{id}", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(streamKeys.detail(projectId, id), saved);
      return queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId), exact: true });
    },
  });
}

/** Deletes a stream; the list reloads. */
export function useDeleteStream(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        api.DELETE("/api/projects/{projectId}/streams/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    // The page is forgotten by whoever leaves it, once it no longer shows; forgetting it here
    // would refetch a stream that no longer exists.
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId), exact: true }),
  });
}

/** Who is connected to a stream now. */
export function useStreamClients(projectId: string, id: string) {
  return useQuery({
    queryKey: streamKeys.clients(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/streams/{id}/clients", {
          params: { path: { projectId, id } },
        }),
      ),
  });
}

/** Closes a client's connection; the page and the list count one fewer. */
export function useDisconnectClient(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (clientId: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/streams/{id}/clients/{clientId}", {
          params: { path: { projectId, id, clientId } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId) }),
  });
}

/** A client with its subscription, what happened to its connection and its last events. */
export function useStreamClient(projectId: string, id: string, clientId: string) {
  return useQuery({
    queryKey: [...streamKeys.clients(projectId, id), clientId] as const,
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/streams/{id}/clients/{clientId}", {
          params: { path: { projectId, id, clientId } },
        }),
      ),
    refetchInterval: 3000,
  });
}

/** A stream's recordings; checked often while one is running, so its count moves. */
export function useStreamRecordings(projectId: string, id: string) {
  return useQuery({
    queryKey: streamKeys.recordings(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/streams/{id}/recordings", {
          params: { path: { projectId, id } },
        }),
      ),
    refetchInterval: (query) =>
      query.state.data?.some((recording) => recording.status === "RECORDING") ? 1000 : false,
  });
}

/** Starts, stops or deletes a recording; the list reloads. */
export function useRecordingActions(projectId: string, id: string) {
  const queryClient = useQueryClient();
  const onSuccess = () =>
    queryClient.invalidateQueries({ queryKey: streamKeys.recordings(projectId, id) });
  const start = useMutation({
    mutationFn: () =>
      request(
        api.POST("/api/projects/{projectId}/streams/{id}/recordings", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess,
  });
  const stop = useMutation({
    mutationFn: (recordingId: string) =>
      request(
        api.POST("/api/projects/{projectId}/streams/{id}/recordings/{recordingId}/stop", {
          params: { path: { projectId, id, recordingId } },
        }),
      ),
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: (recordingId: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/streams/{id}/recordings/{recordingId}", {
          params: { path: { projectId, id, recordingId } },
        }),
      ),
    onSuccess,
  });
  return { start, stop, remove };
}

/** Sends an event now to every client connected. */
export function useSendEvent(projectId: string, id: string) {
  return useMutation({
    mutationFn: (event: Record<string, unknown>) =>
      request(
        api.POST("/api/projects/{projectId}/streams/{id}/events", {
          params: { path: { projectId, id } },
          body: { event },
        }),
      ),
  });
}

/** Puts one source in a state now. */
export function useForceState(projectId: string, id: string) {
  return useMutation({
    mutationFn: ({ sourceId, state }: { sourceId: string; state: string }) =>
      request(
        api.POST("/api/projects/{projectId}/streams/{id}/sources/{sourceId}/state", {
          params: { path: { projectId, id, sourceId } },
          body: { state },
        }),
      ),
  });
}

/** Starts the stream over, or makes a new control key; the page shows the stream as answered. */
export function useStreamAction(projectId: string, id: string, action: "restart" | "control-key") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        action === "restart"
          ? api.POST("/api/projects/{projectId}/streams/{id}/restart", {
              params: { path: { projectId, id } },
            })
          : api.POST("/api/projects/{projectId}/streams/{id}/control-key", {
              params: { path: { projectId, id } },
            }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(streamKeys.detail(projectId, id), saved);
      return queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId), exact: true });
    },
  });
}

/** Most a file of events may weigh to play back. */
export const REPLAY_MAX_BYTES = 10 * 1024 * 1024;

/** Uploads a file of events and returns it read: how many, how long, the first ones. */
export function useUploadReplayFile(projectId: string, id: string) {
  return useMutation({
    mutationFn: (body: Schemas["StreamReplayFileRequest"]) =>
      request(
        api.POST("/api/projects/{projectId}/streams/{id}/replay-files", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
  });
}

/** A recording's events as NDJSON text, one event per line. */
export function downloadRecording(projectId: string, id: string, recordingId: string) {
  return request(
    api.GET("/api/projects/{projectId}/streams/{id}/recordings/{recordingId}/events", {
      params: { path: { projectId, id, recordingId } },
      parseAs: "text",
    }),
  );
}

/** One event made from fields not saved yet, as the server would send it. */
export function useStreamPreview(
  projectId: string,
  body: Schemas["StreamPreviewRequest"],
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["projects", "streams", projectId, "preview", body] as const,
    queryFn: () =>
      request(
        api.POST("/api/projects/{projectId}/streams/preview", {
          params: { path: { projectId } },
          body,
        }),
      ),
    enabled,
    placeholderData: (previous) => previous,
    staleTime: Infinity,
  });
}

/** A page of the sources a stream would make, with what was set by hand. */
export function useStreamSources(
  projectId: string,
  body: Schemas["StreamSourcesRequest"],
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["projects", "streams", projectId, "sources", body] as const,
    queryFn: () =>
      request(
        api.POST("/api/projects/{projectId}/streams/sources", {
          params: { path: { projectId } },
          body,
        }),
      ),
    enabled,
    placeholderData: (previous) => previous,
    staleTime: Infinity,
  });
}

export function useCreateStream(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StreamRequest) =>
      request(
        api.POST("/api/projects/{projectId}/streams", { params: { path: { projectId } }, body }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId) }),
  });
}

/** Starts or pauses a stream; the list shows the change before the server answers. */
export function useSetStreamStatus(projectId: string) {
  const queryClient = useQueryClient();
  const key = streamKeys.list(projectId);
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StreamStatus }) =>
      request(
        api.PATCH("/api/projects/{projectId}/streams/{id}", {
          params: { path: { projectId, id } },
          body: { status },
        }),
      ),
    onMutate: async ({ id, status }) => {
      const detailKey = streamKeys.detail(projectId, id);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<StreamSummary[]>(key);
      const previousDetail = queryClient.getQueryData<StreamDetail>(detailKey);
      queryClient.setQueryData<StreamSummary[]>(key, (current) =>
        current?.map((stream) => (stream.id === id ? { ...stream, status } : stream)),
      );
      queryClient.setQueryData<StreamDetail>(detailKey, (current) =>
        current ? { ...current, status } : current,
      );
      return { previous, previousDetail };
    },
    onError: (_error, { id }, context) => {
      queryClient.setQueryData(key, context?.previous);
      queryClient.setQueryData(streamKeys.detail(projectId, id), context?.previousDetail);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
