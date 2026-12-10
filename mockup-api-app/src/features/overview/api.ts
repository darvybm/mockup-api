import { useQuery } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type Overview = Schemas["ProjectOverviewResponse"];

/** The project's traffic and what the overview needs beyond its pieces; refreshed now and then. */
export function useOverview(projectId: string) {
  return useQuery({
    queryKey: ["projects", projectId, "overview"],
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/overview", { params: { path: { projectId } } })),
    refetchInterval: 15_000,
  });
}
