import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type WebhookSummary = Schemas["WebhookSummaryResponse"];
export type WebhookStatus = Schemas["WebhookStatus"];
export type WebhookTrigger = Schemas["WebhookTrigger"];
export type WebhookRequest = Schemas["WebhookRequest"];
export type WebhookResourceEvent = Schemas["WebhookResourceEvent"];

export type WebhookDetail = Schemas["WebhookDetailResponse"];
export type WebhookSchema = Schemas["WebhookUpdateRequest"];
export type WebhookDeliveryAttempt = Schemas["WebhookDeliveryResponse"];
export type WebhookDeliveryDetail = Schemas["WebhookDeliveryDetailResponse"];
export type WebhookDeliveryOutcome = Schemas["WebhookDeliveryOutcome"];

export const webhookKeys = {
  list: (projectId: string) => ["projects", "webhooks", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "webhooks", projectId, id] as const,
  deliveries: (projectId: string, id: string) =>
    ["projects", "webhooks", projectId, id, "deliveries"] as const,
};

/** A project's webhooks, with how their deliveries went today. */
export function useWebhooks(projectId: string) {
  return useQuery({
    queryKey: webhookKeys.list(projectId),
    queryFn: () =>
      request(api.GET("/api/projects/{projectId}/webhooks", { params: { path: { projectId } } })),
    // Deliveries keep arriving: the cards follow them.
    refetchInterval: 10_000,
  });
}

/** Creates a webhook; the list reloads. */
export function useCreateWebhook(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: WebhookRequest) =>
      request(
        api.POST("/api/projects/{projectId}/webhooks", { params: { path: { projectId } }, body }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: webhookKeys.list(projectId) }),
  });
}

/** Pauses or resumes a webhook; the list updates at once. */
export function useSetWebhookStatus(projectId: string) {
  const queryClient = useQueryClient();
  const key = webhookKeys.list(projectId);
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: WebhookStatus }) =>
      request(
        api.PATCH("/api/projects/{projectId}/webhooks/{id}", {
          params: { path: { projectId, id } },
          body: { status },
        }),
      ),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<WebhookSummary[]>(key);
      queryClient.setQueryData<WebhookSummary[]>(key, (current) =>
        current?.map((webhook) => (webhook.id === id ? { ...webhook, status } : webhook)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => queryClient.setQueryData(key, context?.previous),
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

/** A webhook with everything that shapes its deliveries. */
export function useWebhook(projectId: string, id: string) {
  return useQuery({
    queryKey: webhookKeys.detail(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/webhooks/{id}", { params: { path: { projectId, id } } }),
      ),
  });
}

/** Saves a webhook's settings; the list and the page show them at once. */
export function useUpdateWebhook(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: WebhookSchema) =>
      request(
        api.PUT("/api/projects/{projectId}/webhooks/{id}", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(webhookKeys.detail(projectId, id), saved);
      return queryClient.invalidateQueries({ queryKey: webhookKeys.list(projectId), exact: true });
    },
  });
}

/** Deletes a webhook and its deliveries; the list reloads. */
export function useDeleteWebhook(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        api.DELETE("/api/projects/{projectId}/webhooks/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: webhookKeys.list(projectId), exact: true }),
  });
}

/** Sends an event now, by hand; the deliveries and the counts follow. */
export function useSendWebhook(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        api.POST("/api/projects/{projectId}/webhooks/{id}/send", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects", "webhooks", projectId] }),
  });
}

/** A page of a webhook's attempts, newest first, maybe only those of one outcome. */
export function useWebhookDeliveries(
  projectId: string,
  id: string,
  {
    page,
    size,
    outcome,
    q,
  }: { page: number; size: number; outcome: WebhookDeliveryOutcome | null; q: string },
) {
  return useQuery({
    queryKey: [...webhookKeys.deliveries(projectId, id), page, size, outcome, q] as const,
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/webhooks/{id}/deliveries", {
          params: {
            path: { projectId, id },
            query: { page, size, ...(outcome ? { outcome } : {}), ...(q ? { q } : {}) },
          },
        }),
      ),
    placeholderData: (previous) => previous,
    refetchInterval: 5000,
  });
}

/** One attempt with what was sent and answered, and its siblings for the same event. */
export function useWebhookDelivery(projectId: string, id: string, deliveryId: string | null) {
  return useQuery({
    enabled: deliveryId !== null,
    queryKey: [...webhookKeys.deliveries(projectId, id), "one", deliveryId] as const,
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/webhooks/{id}/deliveries/{deliveryId}", {
          params: { path: { projectId, id, deliveryId: deliveryId ?? "" } },
        }),
      ),
  });
}

/** Sends an attempt's event again. */
export function useRedeliver(projectId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (deliveryId: string) =>
      request(
        api.POST("/api/projects/{projectId}/webhooks/{id}/deliveries/{deliveryId}/redeliver", {
          params: { path: { projectId, id, deliveryId } },
        }),
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["projects", "webhooks", projectId] }),
  });
}

/** A new signing secret or control key; the page shows it at once. */
export function useWebhookAction(projectId: string, id: string, action: "secret" | "control-key") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(
        action === "secret"
          ? api.POST("/api/projects/{projectId}/webhooks/{id}/secret", {
              params: { path: { projectId, id } },
            })
          : api.POST("/api/projects/{projectId}/webhooks/{id}/control-key", {
              params: { path: { projectId, id } },
            }),
      ),
    onSuccess: (saved) => queryClient.setQueryData(webhookKeys.detail(projectId, id), saved),
  });
}
