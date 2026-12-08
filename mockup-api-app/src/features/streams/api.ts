import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type StreamSummary = Schemas["StreamSummaryResponse"];
export type StreamStatus = Schemas["StreamStatus"];
export type StreamRequest = Schemas["StreamRequest"];
export type StreamDetail = Schemas["StreamDetailResponse"];
export type StreamSchema = Schemas["StreamUpdateRequest"];
export type StreamRhythm = Schemas["StreamRhythm"];
export type StreamClient = Schemas["StreamClientResponse"];

export const streamKeys = {
  list: (projectId: string) => ["projects", "streams", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "streams", projectId, id] as const,
  clients: (projectId: string, id: string) =>
    ["projects", "streams", projectId, id, "clients"] as const,
};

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
