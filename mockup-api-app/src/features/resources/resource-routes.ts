import type { HttpMethod } from "@/features/endpoints/api";
import type { Schemas } from "@/lib/api/client";
import { textOf } from "@/lib/values";

import type { ResourceRecord } from "./api";
import type { ResourceField } from "./resource-fields";

export type ResourceOperation = Schemas["ResourceOperation"];

/** The routes of a resource in the order they are shown: first the collection, then one record. */
export const ROUTE_GROUPS = [
  { key: "collection", operations: ["LIST", "CREATE"] },
  { key: "record", operations: ["GET", "REPLACE", "UPDATE", "DELETE"] },
] as const satisfies readonly { key: string; operations: readonly ResourceOperation[] }[];

export const METHOD_OF: Record<ResourceOperation, HttpMethod> = {
  LIST: "GET",
  CREATE: "POST",
  GET: "GET",
  REPLACE: "PUT",
  UPDATE: "PATCH",
  DELETE: "DELETE",
};

/** Statuses each route answers with, the success first. */
export type RouteStatus = 200 | 201 | 204 | 400 | 404 | 409;

export const STATUSES: Record<ResourceOperation, readonly RouteStatus[]> = {
  LIST: [200],
  CREATE: [201, 400, 409],
  GET: [200, 404],
  REPLACE: [200, 400, 404],
  UPDATE: [200, 400, 404],
  DELETE: [204, 404],
};

const ON_RECORD = new Set<ResourceOperation>(["GET", "REPLACE", "UPDATE", "DELETE"]);
const WITH_BODY = new Set<ResourceOperation>(["CREATE", "REPLACE", "UPDATE"]);

export const isOnRecord = (operation: ResourceOperation) => ON_RECORD.has(operation);
export const hasBody = (operation: ResourceOperation) => WITH_BODY.has(operation);

/** The route as documented: "/captures/{id}". */
export const routeOf = (basePath: string, operation: ResourceOperation) =>
  isOnRecord(operation) ? `${basePath}/{id}` : basePath;

/** A value of a field's type, for examples when the resource has no records yet. */
function placeholderOf(field: ResourceField): unknown {
  switch (field.type) {
    case "INTEGER":
      return 1;
    case "NUMBER":
      return 1.5;
    case "BOOLEAN":
      return true;
    case "DATE":
      return "2026-12-07T10:30:00Z";
    case "UUID":
      return "9f3c2a1e-4b7d-4e2a-9c1f-5d8e7a6b3c21";
    case "OBJECT":
      return Object.fromEntries(
        (field.fields ?? []).map((child) => [child.name, placeholderOf(child)]),
      );
    case "ARRAY":
      return field.items ? [placeholderOf(field.items)] : [];
    default:
      return "texto";
  }
}

/** A record to show in examples: a real one when there is any, or one built from the fields. */
export function sampleOf(
  fields: ResourceField[],
  record: ResourceRecord | undefined,
): ResourceRecord {
  return record ?? Object.fromEntries(fields.map((field) => [field.name, placeholderOf(field)]));
}

/** The body a route expects, from a sample record; null for the routes without one. */
export function bodyOf(
  operation: ResourceOperation,
  sample: ResourceRecord,
  idField: string,
  fields: ResourceField[] = [],
): ResourceRecord | null {
  if (!hasBody(operation)) return null;
  const entries = Object.entries(sample).filter(([name]) => name !== idField);
  if (operation !== "UPDATE") return Object.fromEntries(entries);
  // A partial update shows that only some fields are needed: plain values read best.
  const plain = new Set(
    fields
      .filter((field) => !field.references && field.type !== "OBJECT" && field.type !== "ARRAY")
      .map((field) => field.name),
  );
  const preferred = entries.filter(([name]) => plain.has(name));
  return Object.fromEntries((preferred.length > 0 ? preferred : entries).slice(0, 2));
}

/** How the project shapes lists: its paging style and envelope, and the resource's page size. */
export interface ListShape {
  paginationStyle: "PAGE" | "OFFSET" | "CURSOR";
  responseEnvelope: "NONE" | "DATA_META";
  pageSize: number;
  total: number;
}

/** What the list says about its paging, inside "meta" when it has an envelope. */
function metaOf({ paginationStyle, pageSize, total }: ListShape) {
  switch (paginationStyle) {
    case "OFFSET":
      return { offset: 0, limit: pageSize, total };
    case "CURSOR":
      return { nextCursor: "eyJpZCI6MjB9", limit: pageSize };
    default:
      return {
        page: 1,
        size: pageSize,
        totalElements: total,
        totalPages: Math.ceil(total / pageSize),
      };
  }
}

/** What a route answers on success, from a sample record; null when it has no body. */
export function responseOf(
  operation: ResourceOperation,
  sample: ResourceRecord,
  list: ListShape,
): unknown {
  if (operation === "DELETE") return null;
  if (operation !== "LIST") return sample;
  return list.responseEnvelope === "DATA_META" ? { data: [sample], meta: metaOf(list) } : [sample];
}

/** Where a list without an envelope puts its paging: a header. */
export const pagingHeaderOf = (style: ListShape["paginationStyle"]) =>
  style === "CURSOR" ? "X-Next-Cursor" : "X-Total-Count";

/** The route with a record's id in place of "{id}", to call it for real. */
export function pathFor(basePath: string, operation: ResourceOperation, id: unknown) {
  return isOnRecord(operation) ? `${basePath}/${encodeURIComponent(textOf(id ?? 1))}` : basePath;
}

const quote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** A cURL command for a route, ready to paste in a terminal. */
export function curlOf(method: HttpMethod, url: string, body: unknown): string {
  const parts = [`curl -X ${method} ${quote(url)}`];
  if (body !== null && body !== undefined) {
    parts.push(`-H 'Content-Type: application/json'`, `-d ${quote(JSON.stringify(body))}`);
  }
  return parts.join(" \\\n  ");
}

/** Query parameters the list route takes, with an example value each. */
export type ListParamKey =
  "page" | "size" | "offset" | "limit" | "cursor" | "sort" | "q" | "filter" | "expand";

export function listParamsOf(
  fields: ResourceField[],
  idField: string,
  list: Pick<ListShape, "paginationStyle" | "pageSize">,
): { name: string; example: string; key: ListParamKey }[] {
  const filter = fields.find((field) => field.name !== idField && !field.references) ?? fields[0];
  const relation = fields.find((field) => field.references);
  const size = String(list.pageSize);
  const paging: { name: string; example: string; key: ListParamKey }[] =
    list.paginationStyle === "OFFSET"
      ? [
          { name: "offset", example: "0", key: "offset" },
          { name: "limit", example: size, key: "limit" },
        ]
      : list.paginationStyle === "CURSOR"
        ? [
            { name: "cursor", example: "eyJpZCI6MjB9", key: "cursor" },
            { name: "limit", example: size, key: "limit" },
          ]
        : [
            { name: "page", example: "1", key: "page" },
            { name: "size", example: size, key: "size" },
          ];
  return [
    ...paging,
    { name: "sort", example: `${filter?.name ?? idField},desc`, key: "sort" },
    { name: "q", example: "texto", key: "q" },
    ...(filter ? [{ name: filter.name, example: filter.name, key: "filter" as const }] : []),
    ...(relation ? [{ name: "expand", example: relation.name, key: "expand" as const }] : []),
  ];
}
