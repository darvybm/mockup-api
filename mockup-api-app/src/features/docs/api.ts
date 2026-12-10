import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request } from "@/lib/api/client";

const docsKey = (projectId: string) => ["projects", "docs", projectId] as const;

/** A project's docs, as its owner reads them. */
export function useDocs(projectId: string) {
  return useQuery({
    queryKey: docsKey(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/docs", { params: { path: { projectId } } })),
  });
}

/** Shared docs, read without signing in. */
export function usePublicDocs(publicId: string) {
  return useQuery({
    queryKey: ["public-docs", publicId],
    queryFn: () =>
      request(api.GET("/api/public/docs/{publicId}", { params: { path: { publicId } } })),
    retry: false,
  });
}

export function useSetDocsSharing(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shared: boolean) =>
      request(
        api.PUT("/api/projects/{projectId}/docs/sharing", {
          params: { path: { projectId } },
          body: { shared },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: docsKey(projectId) }),
  });
}

/** Where the shared docs live. */
export const publicDocsUrl = (publicId: string) => `${globalThis.location.origin}/docs/${publicId}`;
