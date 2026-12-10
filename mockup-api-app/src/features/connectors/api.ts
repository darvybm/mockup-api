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
  destinations: (projectId: string, owner: { kind: string; id: string }) =>
    ["projects", "destinations", projectId, owner.kind, owner.id] as const,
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

/** What a destination sends: a stream's events, a resource's changes or a webhook's deliveries. */
export interface DestinationOwner {
  kind: "stream" | "resource" | "webhook";
  id: string;
}

export type RecordChange = Schemas["RecordChange"];
export const RECORD_CHANGES: readonly RecordChange[] = ["CREATED", "UPDATED", "DELETED"];

const listCall = (projectId: string, owner: DestinationOwner) => {
  switch (owner.kind) {
    case "stream":
      return api.GET("/api/projects/{projectId}/streams/{streamId}/destinations", {
        params: { path: { projectId, streamId: owner.id } },
      });
    case "resource":
      return api.GET("/api/projects/{projectId}/resources/{resourceId}/destinations", {
        params: { path: { projectId, resourceId: owner.id } },
      });
    default:
      return api.GET("/api/projects/{projectId}/webhooks/{webhookId}/destinations", {
        params: { path: { projectId, webhookId: owner.id } },
      });
  }
};

const createCall = (projectId: string, owner: DestinationOwner, body: DestinationRequest) => {
  switch (owner.kind) {
    case "stream":
      return api.POST("/api/projects/{projectId}/streams/{streamId}/destinations", {
        params: { path: { projectId, streamId: owner.id } },
        body,
      });
    case "resource":
      return api.POST("/api/projects/{projectId}/resources/{resourceId}/destinations", {
        params: { path: { projectId, resourceId: owner.id } },
        body,
      });
    default:
      return api.POST("/api/projects/{projectId}/webhooks/{webhookId}/destinations", {
        params: { path: { projectId, webhookId: owner.id } },
        body,
      });
  }
};

const updateCall = (
  projectId: string,
  owner: DestinationOwner,
  id: string,
  body: DestinationRequest,
) => {
  switch (owner.kind) {
    case "stream":
      return api.PUT("/api/projects/{projectId}/streams/{streamId}/destinations/{id}", {
        params: { path: { projectId, streamId: owner.id, id } },
        body,
      });
    case "resource":
      return api.PUT("/api/projects/{projectId}/resources/{resourceId}/destinations/{id}", {
        params: { path: { projectId, resourceId: owner.id, id } },
        body,
      });
    default:
      return api.PUT("/api/projects/{projectId}/webhooks/{webhookId}/destinations/{id}", {
        params: { path: { projectId, webhookId: owner.id, id } },
        body,
      });
  }
};

const deleteCall = (projectId: string, owner: DestinationOwner, id: string) => {
  switch (owner.kind) {
    case "stream":
      return api.DELETE("/api/projects/{projectId}/streams/{streamId}/destinations/{id}", {
        params: { path: { projectId, streamId: owner.id, id } },
      });
    case "resource":
      return api.DELETE("/api/projects/{projectId}/resources/{resourceId}/destinations/{id}", {
        params: { path: { projectId, resourceId: owner.id, id } },
      });
    default:
      return api.DELETE("/api/projects/{projectId}/webhooks/{webhookId}/destinations/{id}", {
        params: { path: { projectId, webhookId: owner.id, id } },
      });
  }
};

/** Where a stream's events, a resource's changes or a webhook's deliveries are also sent. */
export function useDestinations(projectId: string, owner: DestinationOwner) {
  return useQuery({
    queryKey: connectionKeys.destinations(projectId, owner),
    queryFn: () => request(listCall(projectId, owner)),
    // Refreshes on its own while it is on screen, so the counters move.
    refetchInterval: 5000,
  });
}

function useRefreshDestinations(projectId: string, owner: DestinationOwner) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: connectionKeys.destinations(projectId, owner) }),
      queryClient.invalidateQueries({ queryKey: connectionKeys.list(projectId) }),
    ]);
}

/** Creates a destination, or edits it when an id is given. */
export function useSaveDestination(projectId: string, owner: DestinationOwner) {
  const refresh = useRefreshDestinations(projectId, owner);
  return useMutation({
    mutationFn: ({ id, body }: { id?: string; body: DestinationRequest }) =>
      request(id ? updateCall(projectId, owner, id, body) : createCall(projectId, owner, body)),
    onSuccess: refresh,
  });
}

export function useDeleteDestination(projectId: string, owner: DestinationOwner) {
  const refresh = useRefreshDestinations(projectId, owner);
  return useMutation({
    mutationFn: (id: string) => request(deleteCall(projectId, owner, id)),
    onSuccess: refresh,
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
    operations: destination.operations ?? null,
  };
}
