import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type Connection = Schemas["ConnectionResponse"];
export type ConnectionRequest = Schemas["ConnectionRequest"];
export type ConnectionSettings = Schemas["ConnectionSettings"];
export type Destination = Schemas["DestinationResponse"];
export type DestinationRequest = Schemas["DestinationRequest"];
export type DestinationCompression = Schemas["DestinationCompression"];

export const COMPRESSIONS: readonly DestinationCompression[] = [
  "NONE",
  "GZIP",
  "SNAPPY",
  "LZ4",
  "ZSTD",
];

export const connectionKeys = {
  list: (projectId: string) => ["projects", "connections", projectId] as const,
  destinations: (projectId: string, streamId: string) =>
    ["projects", "destinations", projectId, streamId] as const,
};

/** The project's saved connections, newest first. */
export function useConnections(projectId: string | undefined) {
  return useQuery({
    queryKey: connectionKeys.list(projectId ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/connections", {
          params: { path: { projectId: projectId ?? "" } },
        }),
      ),
    enabled: Boolean(projectId),
  });
}

/** Creates a connection, or edits it when an id is given. */
export function useSaveConnection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: ConnectionRequest }) =>
      id
        ? request(
            api.PUT("/api/projects/{projectId}/connections/{id}", {
              params: { path: { projectId, id } },
              body,
            }),
          )
        : request(
            api.POST("/api/projects/{projectId}/connections", {
              params: { path: { projectId } },
              body,
            }),
          ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
  });
}

export function useDeleteConnection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/connections/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
  });
}

/** Tries a saved connection and keeps the outcome on it. */
export function useTestConnection(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.POST("/api/projects/{projectId}/connections/{id}/test", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
  });
}

/** Where a stream's events are also sent. Refreshes on its own while the tab is open. */
export function useDestinations(projectId: string, streamId: string) {
  return useQuery({
    queryKey: connectionKeys.destinations(projectId, streamId),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/streams/{streamId}/destinations", {
          params: { path: { projectId, streamId } },
        }),
      ),
    refetchInterval: 5000,
  });
}

/** Creates a destination, or edits it when an id is given. */
export function useSaveDestination(projectId: string, streamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: DestinationRequest }) =>
      id
        ? request(
            api.PUT("/api/projects/{projectId}/streams/{streamId}/destinations/{id}", {
              params: { path: { projectId, streamId, id } },
              body,
            }),
          )
        : request(
            api.POST("/api/projects/{projectId}/streams/{streamId}/destinations", {
              params: { path: { projectId, streamId } },
              body,
            }),
          ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: connectionKeys.destinations(projectId, streamId),
        }),
        queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
      ]),
  });
}

export function useDeleteDestination(projectId: string, streamId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/streams/{streamId}/destinations/{id}", {
          params: { path: { projectId, streamId, id } },
        }),
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: connectionKeys.destinations(projectId, streamId),
        }),
        queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
      ]),
  });
}

/** The request that saves a destination as it is, to change one field of it. */
export function toDestinationRequest(destination: Destination): DestinationRequest {
  return {
    connectionId: destination.connectionId,
    enabled: destination.enabled,
    target: destination.target,
    format: destination.format,
    partitionKey: destination.partitionKey,
    batchSize: destination.batchSize,
    batchIntervalMs: destination.batchIntervalMs,
    compression: destination.compression,
    applyChaos: destination.applyChaos,
  };
}
