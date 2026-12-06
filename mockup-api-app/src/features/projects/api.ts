import { queryOptions, useQuery } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type Project = Schemas["ProjectResponse"];
export type ProjectSummary = Schemas["ProjectSummaryResponse"];

/** Large enough to list every project of a user at once (the server caps pages at 100). */
const PROJECT_PAGE_SIZE = 100;

export const projectKeys = {
  all: ["projects"] as const,
  list: () => [...projectKeys.all, "list"] as const,
  detail: (id: string) => [...projectKeys.all, "detail", id] as const,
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

/** Base URL of a project's mock API, as clients call it. */
export function mockBaseUrl(publicId: string): string {
  return `${globalThis.location.origin}/m/${publicId}`;
}
