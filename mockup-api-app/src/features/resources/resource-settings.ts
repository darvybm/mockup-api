import type { ResourceDetail } from "./api";
import { BASE_PATH, type ResourceField } from "./resource-fields";
import type { ResourceOperation } from "./resource-routes";

export const DEFAULT_PAGE_SIZE = 20;
export const DEFAULT_MAX_PAGE_SIZE = 100;
/** The largest page a resource may allow. */
export const MAX_PAGE_SIZE = 1000;
/** The longest latency a resource may simulate, as for the project's default. */
export const MAX_DELAY_MS = 10_000;

/** Types a field needs to identify records. */
export const ID_TYPES = new Set<ResourceField["type"]>(["INTEGER", "UUID", "STRING"]);

/** Top-level fields that can identify records. */
export const idCandidates = (fields: ResourceField[]) =>
  fields.filter((field) => field.name.trim() !== "" && ID_TYPES.has(field.type));

export interface ResourceSettings {
  idField: string;
  defaultPageSize: number;
  maxPageSize: number;
  delayMs: number | null;
}

export type SettingsProblem = "idField" | "defaultPageSize" | "maxPageSize" | "delayMs";

const between = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

/** What is wrong with a resource's settings, if anything. */
export function settingsProblems(
  settings: ResourceSettings,
  fields: ResourceField[],
): SettingsProblem[] {
  return [
    ...(idCandidates(fields).some((field) => field.name === settings.idField)
      ? []
      : (["idField"] as const)),
    ...(between(settings.maxPageSize, 1, MAX_PAGE_SIZE) ? [] : (["maxPageSize"] as const)),
    ...(between(settings.defaultPageSize, 1, Math.max(1, settings.maxPageSize))
      ? []
      : (["defaultPageSize"] as const)),
    ...(settings.delayMs === null || between(settings.delayMs, 0, MAX_DELAY_MS)
      ? []
      : (["delayMs"] as const)),
  ];
}

/** What the editor keeps of a resource apart from its fields: saved with them. */
export interface ResourceMeta extends ResourceSettings {
  name: string;
  icon: string | null;
  basePath: string;
  operations: ResourceOperation[];
}

export const metaOf = (resource: ResourceDetail): ResourceMeta => ({
  name: resource.name,
  icon: resource.icon,
  basePath: resource.basePath,
  operations: resource.operations,
  idField: resource.idField,
  defaultPageSize: resource.defaultPageSize,
  maxPageSize: resource.maxPageSize,
  delayMs: resource.delayMs,
});

/** Whether two metas say the same, whatever the order of their operations. */
export const sameMeta = (a: ResourceMeta, b: ResourceMeta) =>
  JSON.stringify({ ...a, operations: a.operations.toSorted() }) ===
  JSON.stringify({ ...b, operations: b.operations.toSorted() });

export type MetaProblem = "name" | "basePath" | SettingsProblem;

/** Problems of the meta that stop saving. */
export function metaProblems(
  meta: ResourceMeta,
  fields: ResourceField[],
): Record<MetaProblem, boolean> {
  const settings = new Set(settingsProblems(meta, fields));
  return {
    name: meta.name.trim() === "",
    basePath: !BASE_PATH.test(meta.basePath),
    idField: settings.has("idField"),
    defaultPageSize: settings.has("defaultPageSize"),
    maxPageSize: settings.has("maxPageSize"),
    delayMs: settings.has("delayMs"),
  };
}
