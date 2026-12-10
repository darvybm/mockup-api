import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { projectKeys } from "@/features/projects/api";
import { api, request, type Schemas } from "@/lib/api/client";

export type EndpointSummary = Schemas["EndpointSummaryResponse"];
export type EndpointRequest = Schemas["EndpointRequest"];
export type HttpMethod = EndpointSummary["method"];

export const HTTP_METHODS: readonly HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/** The server caps pages at 100; a project holds at most 200 endpoints. */
const ENDPOINT_PAGE_SIZE = 100;

export const endpointKeys = {
  list: (projectId: string) => ["projects", "endpoints", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "endpoints", projectId, id] as const,
};

/** One endpoint with its responses and rules; disabled for a new endpoint (no id yet). */
export function useEndpoint(projectId: string, id: string | undefined) {
  return useQuery({
    queryKey: endpointKeys.detail(projectId, id ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/endpoints/{id}", {
          params: { path: { projectId, id: id ?? "" } },
        }),
      ),
    enabled: id !== undefined,
  });
}

/** Every endpoint of a project (up to the page cap), sorted by path on the server. */
export function useEndpoints(projectId: string) {
  return useQuery({
    queryKey: endpointKeys.list(projectId),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/endpoints", {
          params: {
            path: { projectId },
            query: { size: ENDPOINT_PAGE_SIZE, sort: ["pathTemplate,asc"] },
          },
        }),
      ),
  });
}

/** After a change, the list, the project cards and their previews refresh. */
function useRefreshAfter(projectId: string) {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: endpointKeys.list(projectId) });
    void queryClient.invalidateQueries({ queryKey: projectKeys.all });
  };
}

export function useCreateEndpoint(projectId: string) {
  const refresh = useRefreshAfter(projectId);
  return useMutation({
    mutationFn: (body: EndpointRequest) =>
      request(
        api.POST("/api/projects/{projectId}/endpoints", { params: { path: { projectId } }, body }),
      ),
    onSuccess: refresh,
  });
}

/** Saves a whole endpoint: its data, responses and rules. */
export function useUpdateEndpoint(projectId: string, id: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshAfter(projectId);
  return useMutation({
    mutationFn: (body: EndpointRequest) =>
      request(
        api.PUT("/api/projects/{projectId}/endpoints/{id}", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
    onSuccess: (endpoint) => {
      queryClient.setQueryData(endpointKeys.detail(projectId, id), endpoint);
      refresh();
    },
  });
}

/** Turns an endpoint on or off; the list updates at once and rolls back if the call fails. */
export function useSetEndpointEnabled(projectId: string) {
  const queryClient = useQueryClient();
  const refresh = useRefreshAfter(projectId);
  const key = endpointKeys.list(projectId);
  type Page = Schemas["PageResponseEndpointSummaryResponse"];

  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      request(
        api.PATCH("/api/projects/{projectId}/endpoints/{id}", {
          params: { path: { projectId, id } },
          body: { enabled },
        }),
      ),
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Page>(key);
      queryClient.setQueryData<Page>(key, (page) =>
        page
          ? {
              ...page,
              content: page.content.map((endpoint) =>
                endpoint.id === id ? { ...endpoint, enabled } : endpoint,
              ),
            }
          : page,
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(key, context?.previous);
    },
    onSettled: refresh,
  });
}

export function useDuplicateEndpoint(projectId: string) {
  const refresh = useRefreshAfter(projectId);
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.POST("/api/projects/{projectId}/endpoints/{id}/duplicate", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: refresh,
  });
}

export function useDeleteEndpoint(projectId: string) {
  const refresh = useRefreshAfter(projectId);
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/endpoints/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: refresh,
  });
}
