import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type ExportRequest = Schemas["ExportRequest"];
export type ImportResponse = Schemas["ImportResponse"];
export type ImportItem = Schemas["ImportItem"];
export type ImportAction = Schemas["ImportAction"];
export type PortableWarning = Schemas["PortableWarning"];

/**
 * A MockupAPI document of some pieces of the project, or of all of it, written again whenever the
 * format or the records choice changes; never kept, so it always shows the project as it is.
 */
export function useExportDocument(projectId: string, body: ExportRequest, enabled: boolean) {
  return useQuery({
    queryKey: ["projects", projectId, "export", body],
    queryFn: () =>
      request(
        api.POST("/api/projects/{projectId}/export", { params: { path: { projectId } }, body }),
      ),
    enabled,
    gcTime: 0,
    staleTime: 0,
  });
}

/**
 * Reads a document into the project, or into a new one without a project id. With `preview` it
 * only tells what would happen; otherwise everything the project shows is read again.
 */
export function useImport(projectId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ImportRequest"]) =>
      projectId
        ? request(
            api.POST("/api/projects/{projectId}/import", {
              params: { path: { projectId } },
              body,
            }),
          )
        : request(api.POST("/api/projects/import", { body })),
    onSuccess: (_, body) =>
      body.preview ? undefined : queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

/** Saves text as a file the browser downloads. */
export function download(filename: string, content: string) {
  const type = filename.endsWith(".json") ? "application/json" : "application/yaml";
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
