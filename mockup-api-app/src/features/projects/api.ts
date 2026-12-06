import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type Project = Schemas["ProjectResponse"];
export type ProjectSummary = Schemas["ProjectSummaryResponse"];
export type ProjectRequest = Schemas["ProjectRequest"];
export type EndpointSummary = Schemas["EndpointSummaryResponse"];

/** Large enough to list every project of a user at once (the server caps pages at 100). */
const PROJECT_PAGE_SIZE = 100;

export const projectKeys = {
  all: ["projects"] as const,
  list: () => [...projectKeys.all, "list"] as const,
  detail: (id: string) => [...projectKeys.all, "detail", id] as const,
  endpointsPreview: (id: string) => [...projectKeys.all, "endpoints-preview", id] as const,
};

export const projectsQueryOptions = queryOptions({
  queryKey: projectKeys.list(),
  queryFn: () =>
    request(api.GET("/api/projects", { params: { query: { size: PROJECT_PAGE_SIZE } } })),
});

export function useProjects() {
  return useQuery(projectsQueryOptions);
}

export function useProject(id: string | undefined) {
  return useQuery({
    queryKey: projectKeys.detail(id ?? ""),
    queryFn: () => request(api.GET("/api/projects/{id}", { params: { path: { id: id ?? "" } } })),
    enabled: id !== undefined,
  });
}

/** Creates a project and refreshes the list; the new project is cached for its page. */
export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ProjectRequest) => request(api.POST("/api/projects", { body })),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() });
    },
  });
}

/** Saves a project's name, description, color and icon, and refreshes the list. */
export function useUpdateProject(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ProjectRequest) =>
      request(api.PUT("/api/projects/{id}", { params: { path: { id } }, body })),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project);
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() });
    },
  });
}

/** How many routes a project card previews. */
export const ENDPOINT_PREVIEW_SIZE = 3;

/** The first routes of a project, for the preview on its card. */
export function useEndpointsPreview(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: projectKeys.endpointsPreview(projectId),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/endpoints", {
          params: { path: { projectId }, query: { size: ENDPOINT_PREVIEW_SIZE } },
        }),
      ),
    enabled,
  });
}

/** Every endpoint of a project, to count them by method in the list view. */
export function useEndpointMethods(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: [...projectKeys.all, "endpoint-methods", projectId] as const,
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/endpoints", {
          params: { path: { projectId }, query: { size: 100 } },
        }),
      ),
    enabled,
    select: (page) => {
      const counts = new Map<EndpointSummary["method"], number>();
      for (const endpoint of page.content) {
        counts.set(endpoint.method, (counts.get(endpoint.method) ?? 0) + 1);
      }
      return counts;
    },
  });
}

/** Base URL of a project's mock API, as clients call it. */
export function mockBaseUrl(publicId: string): string {
  return `${globalThis.location.origin}/m/${publicId}`;
}
