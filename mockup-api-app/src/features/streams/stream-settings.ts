import { BASE_PATH } from "@/features/resources/resource-fields";

import type { StreamSchema } from "./api";

export type SettingsProblem = "name" | "path" | "seed";

/** The largest seed: a 32-bit signed integer. */
export const SEED_MAX = 2_147_483_647;

/** What keeps a stream's settings from being saved. */
export function settingsProblems(schema: StreamSchema): Set<SettingsProblem> {
  const problems = new Set<SettingsProblem>();
  if (!schema.name.trim()) problems.add("name");
  if (!BASE_PATH.test(schema.path)) problems.add("path");
  const { seed } = schema;
  if (seed !== null && (!Number.isInteger(seed) || seed < 0 || seed > SEED_MAX)) {
    problems.add("seed");
  }
  return problems;
}
