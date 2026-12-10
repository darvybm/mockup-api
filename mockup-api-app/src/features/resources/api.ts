import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { SNAPSHOT_HEADER } from "@/features/snapshots/api";
import { api, request, requestWithResponse, type Schemas } from "@/lib/api/client";

export type ResourceSummary = Schemas["ResourceSummaryResponse"];
export type ResourceDetail = Schemas["ResourceDetailResponse"];
export type ResourceRequest = Schemas["ResourceRequest"];

export const resourceKeys = {
  list: (projectId: string) => ["projects", "resources", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "resources", projectId, id] as const,
};

/** A project's resources, sorted by base path. */
export function useResources(projectId: string) {
  return useQuery({
    queryKey: resourceKeys.list(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/resources", { params: { path: { projectId } } })),
  });
}

export function useResource(projectId: string, id: string | undefined) {
  return useQuery({
    queryKey: resourceKeys.detail(projectId, id ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/resources/{id}", {
          params: { path: { projectId, id: id ?? "" } },
        }),
      ),
    enabled: id !== undefined,
  });
}

export function useCreateResource(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ResourceRequest) =>
      request(
        api.POST("/api/projects/{projectId}/resources", { params: { path: { projectId } }, body }),
      ),
    onSuccess: (resource) => {
      queryClient.setQueryData(resourceKeys.detail(projectId, resource.id), resource);
      void queryClient.invalidateQueries({ queryKey: resourceKeys.list(projectId) });
    },
  });
}

/** Saves a resource's definition: name, icon, path, fields and routes. Its records adapt. */
export function useUpdateResource(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ResourceRequest) =>
      request(
        api.PUT("/api/projects/{projectId}/resources/{id}", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
    onSuccess: (resource) => {
      queryClient.setQueryData(resourceKeys.detail(projectId, id), resource);
      void queryClient.invalidateQueries({ queryKey: resourceKeys.list(projectId) });
    },
  });
}

export function useDeleteResource(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/resources/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: resourceKeys.list(projectId) }),
  });
}

export type ResourceRecord = Schemas["ResourceRecord"];

const recordKeys = {
  all: (projectId: string, id: string) =>
    ["projects", "resources", projectId, id, "records"] as const,
  page: (projectId: string, id: string, page: number, size: number, q: string) =>
    [...recordKeys.all(projectId, id), "page", page, size, q] as const,
  export: (projectId: string, id: string) => [...recordKeys.all(projectId, id), "export"] as const,
  one: (projectId: string, id: string, recordId: string) =>
    [...recordKeys.all(projectId, id), "one", recordId] as const,
};

/** One page of a resource's records, optionally only those containing a text. */
export function useRecords(
  projectId: string,
  id: string,
  { page, size, q }: { page: number; size: number; q: string },
  enabled = true,
) {
  return useQuery({
    enabled,
    queryKey: recordKeys.page(projectId, id, page, size, q),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/resources/{id}/records", {
          params: { path: { projectId, id }, query: { page, size, ...(q && { q }) } },
        }),
      ),
    placeholderData: (previous) => previous,
  });
}

/** One record by its id, or null when there is none. */
export function useRecord(projectId: string, id: string, recordId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: recordKeys.one(projectId, id, recordId),
    queryFn: async () => {
      const { data, response } = await api.GET(
        "/api/projects/{projectId}/resources/{id}/records/{recordId}",
        { params: { path: { projectId, id, recordId } } },
      );
      return response.ok ? (data ?? null) : null;
    },
  });
}

/** Every record of a resource, for the JSON view and exports. */
export function useAllRecords(projectId: string, id: string, enabled = true) {
  return useQuery({
    queryKey: recordKeys.export(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/resources/{id}/records/export", {
          params: { path: { projectId, id } },
        }),
      ),
    enabled,
  });
}

/** After records change: their pages, the resource's count and the list's. */
function useRefreshRecords(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return (detail?: ResourceDetail) => {
    if (detail) queryClient.setQueryData(resourceKeys.detail(projectId, id), detail);
    else
      void queryClient.invalidateQueries({
        queryKey: resourceKeys.detail(projectId, id),
        exact: true,
      });
    void queryClient.invalidateQueries({ queryKey: recordKeys.all(projectId, id) });
    void queryClient.invalidateQueries({ queryKey: resourceKeys.list(projectId) });
  };
}

const recordPath = (projectId: string, id: string) => ({ params: { path: { projectId, id } } });

export function useCreateRecord(projectId: string, id: string) {
  const refresh = useRefreshRecords(projectId, id);
  return useMutation({
    mutationFn: (body: ResourceRecord) =>
      request(
        api.POST("/api/projects/{projectId}/resources/{id}/records", {
          ...recordPath(projectId, id),
          body,
        }),
      ),
    onSuccess: () => refresh(),
  });
}

export function useUpdateRecord(projectId: string, id: string) {
  const refresh = useRefreshRecords(projectId, id);
  return useMutation({
    mutationFn: ({ recordId, record }: { recordId: string; record: ResourceRecord }) =>
      request(
        api.PUT("/api/projects/{projectId}/resources/{id}/records/{recordId}", {
          params: { path: { projectId, id, recordId } },
          body: record,
        }),
      ),
    onSuccess: () => refresh(),
  });
}

export function useDeleteRecords(projectId: string, id: string) {
  const refresh = useRefreshRecords(projectId, id);
  return useMutation({
    mutationFn: (ids: Array<string | number>) =>
      withSnapshot(
        api.POST("/api/projects/{projectId}/resources/{id}/records/bulk-delete", {
          ...recordPath(projectId, id),
          body: { ids },
        }),
      ),
    onSuccess: () => refresh(),
  });
}

/** Replaces every record with new ones made from the fields. */
export function useRegenerateRecords(projectId: string, id: string) {
  const refresh = useRefreshRecords(projectId, id);
  return useMutation({
    mutationFn: (count: number) =>
      withSnapshot(
        api.POST("/api/projects/{projectId}/resources/{id}/records/regenerate", {
          ...recordPath(projectId, id),
          body: { count },
        }),
      ),
    onSuccess: ({ data }) => refresh(data),
  });
}

/** Replaces every record with the ones given, from the JSON view or an import. */
export function useReplaceRecords(projectId: string, id: string) {
  const refresh = useRefreshRecords(projectId, id);
  return useMutation({
    mutationFn: (records: ResourceRecord[]) =>
      withSnapshot(
        api.PUT("/api/projects/{projectId}/resources/{id}/records", {
          ...recordPath(projectId, id),
          body: records,
        }),
      ),
    onSuccess: ({ data }) => refresh(data),
  });
}

/** A change to the records, with the snapshot the server took just before it, if any. */
async function withSnapshot<T>(call: Parameters<typeof requestWithResponse<T>>[0]) {
  const { data, response } = await requestWithResponse(call);
  return { data, snapshotId: response.headers.get(SNAPSHOT_HEADER) };
}
