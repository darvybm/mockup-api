import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, request, type Schemas } from "@/lib/api/client";

export type Scenario = Schemas["ScenarioResponse"];
export type ScenarioUpdate = Schemas["ScenarioUpdateRequest"];
export type ScenarioPreset = Schemas["ScenarioPreset"];
export type ScenarioTemplate = Schemas["ScenarioTemplate"];
export type ScenarioNetwork = Schemas["ScenarioNetwork"];
export type ScenarioAuth = Schemas["ScenarioAuth"];
export type ScenarioStreamOverride = Schemas["ScenarioStreamOverride"];
export type ScenarioWebhookOverride = Schemas["ScenarioWebhookOverride"];

/** Header that applies a scenario to one request, whatever the active one is. */
export const SCENARIO_HEADER = "X-Mockup-Scenario";
export const SCENARIO_TEMPLATES: readonly ScenarioTemplate[] = [
  "EMPTY",
  "SINGLE",
  "BULK",
  "SPARSE",
];

/** Ready-made scenarios, grouped as the new scenario dialog shows them. */
export const PRESET_GROUPS: readonly {
  key: "data" | "network" | "access" | "mixed";
  presets: readonly ScenarioPreset[];
}[] = [
  { key: "data", presets: ["NEW_USER", "BULK_DATA", "SPARSE_DATA"] },
  {
    key: "network",
    presets: ["SLOW_NETWORK", "FLAKY_SERVER", "SERVER_DOWN", "OFFLINE", "RATE_LIMITED"],
  },
  { key: "access", presets: ["LOGGED_OUT", "EXPIRED_TOKEN"] },
  { key: "mixed", presets: ["SALE_DAY"] },
];

/** Network that changes nothing: where switching the network part on starts. */
export const CALM_NETWORK: ScenarioNetwork = {
  latencyMs: 0,
  jitterMs: 0,
  errorRate: 0,
  errorStatus: 503,
  timeoutRate: 0,
  offline: false,
  rateLimitPerMinute: null,
};

export const scenarioKeys = {
  list: (projectId: string) => ["projects", "scenarios", projectId] as const,
  detail: (projectId: string, id: string) => ["projects", "scenarios", projectId, id] as const,
};

/** A project's scenarios, newest first. */
export function useScenarios(projectId: string | undefined) {
  return useQuery({
    queryKey: scenarioKeys.list(projectId ?? ""),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/scenarios", {
          params: { path: { projectId: projectId ?? "" } },
        }),
      ),
    enabled: Boolean(projectId),
  });
}

export function useScenario(projectId: string, id: string) {
  return useQuery({
    queryKey: scenarioKeys.detail(projectId, id),
    queryFn: () =>
      request(
        api.GET("/api/projects/{projectId}/scenarios/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
  });
}

/** The scenario every request of the project is answered with, if any. */
export function useActiveScenario(projectId: string | undefined) {
  const scenarios = useScenarios(projectId);
  return scenarios.data?.find((scenario) => scenario.active);
}

export function useCreateScenario(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Schemas["ScenarioCreateRequest"]) =>
      request(
        api.POST("/api/projects/{projectId}/scenarios", {
          params: { path: { projectId } },
          body,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: scenarioKeys.list(projectId) }),
  });
}

export function useUpdateScenario(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ScenarioUpdate }) =>
      request(
        api.PUT("/api/projects/{projectId}/scenarios/{id}", {
          params: { path: { projectId, id } },
          body,
        }),
      ),
    onSuccess: (saved) => {
      queryClient.setQueryData(scenarioKeys.detail(projectId, saved.id), saved);
      return queryClient.invalidateQueries({ queryKey: scenarioKeys.list(projectId) });
    },
  });
}

export function useDeleteScenario(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(
        api.DELETE("/api/projects/{projectId}/scenarios/{id}", {
          params: { path: { projectId, id } },
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: scenarioKeys.list(projectId) }),
  });
}

/** Answers every request with a scenario, or with the project as it is again with `null`. */
export function useSetActiveScenario(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string | null) => {
      if (id === null) {
        await request(
          api.DELETE("/api/projects/{projectId}/scenarios/active", {
            params: { path: { projectId } },
          }),
        );
        return null;
      }
      return request(
        api.POST("/api/projects/{projectId}/scenarios/{id}/activate", {
          params: { path: { projectId, id } },
        }),
      );
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["projects"] }),
  });
}

/** The scenario as the edit request sends it back. */
export function toUpdate(scenario: Scenario): ScenarioUpdate {
  return {
    name: scenario.name,
    slug: scenario.slug,
    data: scenario.data
      ? {
          source: scenario.data.source,
          template: scenario.data.template,
          snapshotId: scenario.data.snapshotId,
        }
      : null,
    network: scenario.network,
    auth: scenario.auth,
    endpoints: scenario.endpoints,
    streams: scenario.streams,
    webhooks: scenario.webhooks,
  };
}

/** Header value from a name: "Usuario nuevo" gives "usuario-nuevo". */
export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
