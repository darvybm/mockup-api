import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type StreamSummary = Schemas["StreamSummaryResponse"];
export type StreamStatus = Schemas["StreamStatus"];
export type StreamRequest = Schemas["StreamRequest"];

export const streamKeys = {
  list: (projectId: string) => ["projects", "streams", projectId] as const,
};

/** A project's data streams. */
export function useStreams(projectId: string) {
  return useQuery({
    queryKey: streamKeys.list(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/streams", { params: { path: { projectId } } })),
  });
}

export function useCreateStream(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: StreamRequest) =>
      request(
        api.POST("/api/projects/{projectId}/streams", { params: { path: { projectId } }, body }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId) }),
  });
}

/** Starts or pauses a stream; the list shows the change before the server answers. */
export function useSetStreamStatus(projectId: string) {
  const queryClient = useQueryClient();
  const key = streamKeys.list(projectId);
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: StreamStatus }) =>
      request(
        api.PATCH("/api/projects/{projectId}/streams/{id}", {
          params: { path: { projectId, id } },
          body: { status },
        }),
      ),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<StreamSummary[]>(key);
      queryClient.setQueryData<StreamSummary[]>(key, (current) =>
        current?.map((stream) => (stream.id === id ? { ...stream, status } : stream)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      queryClient.setQueryData(key, context?.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}
