import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

/**
 * Response header with the id of the snapshot taken just before a change to the records, so the
 * change can be undone. A real server also lists it in Access-Control-Expose-Headers.
 */
export const SNAPSHOT_HEADER = "X-Mockup-Snapshot";

/** Most automatic snapshots a project keeps; the oldest go first. */
export const MAX_AUTO_SNAPSHOTS = 10;

export type SnapshotSummary = Schemas["SnapshotSummaryResponse"];
export type SnapshotAction = Schemas["SnapshotAction"];
export type SnapshotFile = Schemas["SnapshotFile"];
export type SnapshotResourceDiff = Schemas["SnapshotResourceDiff"];

export const snapshotKeys = {
  list: (projectId: string) => ["projects", "snapshots", projectId] as const,
  compare: (projectId: string, id: string) =>
    ["projects", "snapshots", projectId, id, "compare"] as const,
};

/** A project's snapshots, newest first. */
export function useSnapshots(projectId: string) {
  return useQuery({
    queryKey: snapshotKeys.list(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/snapshots", { params: { path: { projectId } } })),
  });
}

/** Saves the project's data as it is now under a name. */
export function useCreateSnapshot(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      request(
        api.POST("/api/projects/{projectId}/snapshots", {
          params: { path: { projectId } },
          body: { name },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: snapshotKeys.list(projectId) }),
  });
}

/** Adds a snapshot from a file exported before. */
export function useImportSnapshot(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: SnapshotFile) =>
      request(
        api.POST("/api/projects/{projectId}/snapshots/import", {
          params: { path: { projectId } },
          body: file,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: snapshotKeys.list(projectId) }),
  });
}

export function useRenameSnapshot(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      request(
        api.PATCH("/api/projects/{projectId}/snapshots/{id}", {
          params: { path: { projectId, id } },
          body: { name },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: snapshotKeys.list(projectId) }),
  });
}

export function useDeleteSnapshot(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/snapshots/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: snapshotKeys.list(projectId) }),
  });
}

/**
 * Puts the snapshot's records back in the project's resources. The server keeps a backup of the
 * data as it was, so everything that shows records reloads.
 */
export function useRestoreSnapshot(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.POST("/api/projects/{projectId}/snapshots/{id}/restore", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

/** How the project's data differs now from a snapshot, per resource. */
export function useSnapshotCompare(projectId: string, id: string | null) {
  return useQuery({
    queryKey: snapshotKeys.compare(projectId, id ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/snapshots/{id}/compare", {
          params: { path: { projectId, id: id ?? "" } },
        }),
      ),
    enabled: id !== null,
    // The data may have changed since it was last opened.
    staleTime: 0,
  });
}

/** The snapshot as a file to download. */
export function exportSnapshot(projectId: string, id: string) {
  return request(
    api.GET("/api/projects/{projectId}/snapshots/{id}/export", {
      params: { path: { projectId, id } },
    }),
  );
}
