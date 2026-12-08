import { BASE_PATH } from "@/features/resources/resource-fields";

import type { StreamSchema } from "./api";

/** Up to 1000 entities at once, as when creating a stream. */
export const MAX_ENTITIES = 1000;

export type SettingsProblem = "name" | "path" | "entities";

/** What keeps a stream's settings from being saved. */
export function settingsProblems(schema: StreamSchema): Set<SettingsProblem> {
  const problems = new Set<SettingsProblem>();
  if (!schema.name.trim()) problems.add("name");
  if (!BASE_PATH.test(schema.path)) problems.add("path");
  const { entityCount } = schema;
  if (
    schema.source === "FIELDS" &&
    !(Number.isInteger(entityCount) && entityCount >= 1 && entityCount <= MAX_ENTITIES)
  ) {
    problems.add("entities");
  }
  return problems;
}
