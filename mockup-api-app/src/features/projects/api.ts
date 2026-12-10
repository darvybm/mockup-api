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

export type ProjectSettingsRequest = Schemas["ProjectSettingsRequest"];
export type AuthSettingsRequest = Schemas["AuthSettingsRequest"];

/** Keeps the saved project in the cache and refreshes the list, after any change to it. */
function useProjectSaved() {
  const queryClient = useQueryClient();
  return (project: Project) => {
    queryClient.setQueryData(projectKeys.detail(project.id), project);
    void queryClient.invalidateQueries({ queryKey: projectKeys.list() });
  };
}

/** Saves how a project's mock answers: error format, default delay, CORS and list shape. */
export function useUpdateProjectSettings(id: string) {
  const saved = useProjectSaved();
  return useMutation({
    mutationFn: (body: ProjectSettingsRequest) =>
      request(api.PUT("/api/projects/{id}/settings", { params: { path: { id } }, body })),
    onSuccess: saved,
  });
}

/** Saves the authentication a project's mock asks for. Secrets left empty keep their value. */
export function useUpdateProjectAuth(id: string) {
  const saved = useProjectSaved();
  return useMutation({
    mutationFn: (body: AuthSettingsRequest) =>
      request(api.PUT("/api/projects/{id}/auth", { params: { path: { id } }, body })),
    onSuccess: saved,
  });
}

/** Gives a project a new public id, so its old mock URL stops answering. */
export function useRegeneratePublicId(id: string) {
  const saved = useProjectSaved();
  return useMutation({
    mutationFn: () =>
      request(api.POST("/api/projects/{id}/public-id", { params: { path: { id } } })),
    onSuccess: saved,
  });
}

/** Deletes a project with its endpoints. */
export function useDeleteProject(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => request(api.DELETE("/api/projects/{id}", { params: { path: { id } } })),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(id) });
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
