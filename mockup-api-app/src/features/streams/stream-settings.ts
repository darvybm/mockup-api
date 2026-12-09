import { BASE_PATH } from "@/features/resources/resource-fields";

import type { StreamSchema } from "./api";

export type SettingsProblem = "name" | "path";

/** What keeps a stream's settings from being saved. */
export function settingsProblems(schema: StreamSchema): Set<SettingsProblem> {
  const problems = new Set<SettingsProblem>();
  if (!schema.name.trim()) problems.add("name");
  if (!BASE_PATH.test(schema.path)) problems.add("path");
  return problems;
}
