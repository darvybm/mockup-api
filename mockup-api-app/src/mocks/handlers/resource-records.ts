import { http, HttpResponse } from "msw";

import { SNAPSHOT_HEADER } from "@/features/snapshots/api";
import type { Schemas } from "@/lib/api/client";
import { textOf } from "@/lib/values";

import { db } from "../db";
import {
  businessRule,
  conflict,
  noContent,
  notFound,
  nowIso,
  readJson,
  sessionUser,
  unauthorized,
} from "../http";
import { generateRecords, type IdsOf } from "../resource-data";
import type { StoredResource } from "../types";
import { ownedProject } from "./projects";
import { autoSnapshot } from "./snapshots";

type ResourceRecord = Schemas["ResourceRecord"];

const PATH = "/api/projects/:projectId/resources/:id/records";
/** Most records a resource keeps; regenerating or importing more is refused. */
export const MAX_RECORDS = 1000;

/** The resource of a request, or the response that says why there is none. */
function resourceOf(params: Record<string, string | readonly string[] | undefined>) {
  const user = sessionUser();
  if (!user) return unauthorized();
  const project = ownedProject(user, params.projectId);
  if (!project) return notFound("Project");
  const resource = db.state.resources.find(
    (candidate) => candidate.projectId === project.id && candidate.id === params.id,
  );
  return resource ?? notFound("Resource");
}

const idsIn =
  (projectId: string): IdsOf =>
  (path) => {
    const target = db.state.resources.find(
      (candidate) => candidate.projectId === projectId && candidate.basePath === path,
    );
    return target ? target.records.map((record) => record[target.idField]) : [];
  };

const keyOf = (resource: StoredResource, record: ResourceRecord) =>
  textOf(record[resource.idField]);

const isRecord = (value: unknown): value is ResourceRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** An id nobody has: the next integer, or a new UUID. */
function nextId(resource: StoredResource) {
  const type = resource.fields.find((field) => field.name === resource.idField)?.type;
  if (type !== "INTEGER") return crypto.randomUUID();
  const numbers = resource.records.map((record) => Number(record[resource.idField]) || 0);
  return Math.max(0, ...numbers) + 1;
}

function touch(resource: StoredResource) {
  resource.recordCount = resource.records.length;
  resource.updatedAt = nowIso();
  db.commit();
}

const toDetail = ({ records: _records, ...resource }: StoredResource) => resource;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Records with an id each, none repeated: what a list to import must be. */
function validList(resource: StoredResource, list: unknown) {
  if (!Array.isArray(list) || !list.every(isRecord)) return "must be a list of objects";
  if (list.length > MAX_RECORDS) return `at most ${MAX_RECORDS} records`;
  const keys = list.map((record) => keyOf(resource, record));
  if (keys.some((key) => key === "")) return `every record needs ${resource.idField}`;
  if (new Set(keys).size !== keys.length) return `${resource.idField} must not repeat`;
  return null;
}

export const resourceRecordHandlers = [
  http.get(PATH, ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const url = new URL(request.url);
    const term = normalize(url.searchParams.get("q")?.trim() ?? "");
    // A record whose id is exactly the search comes first, so a relation can be found by its id.
    const matching = term
      ? resource.records
          .filter((record) => normalize(JSON.stringify(record)).includes(term))
          .toSorted(
            (a, b) =>
              Number(normalize(keyOf(resource, b)) === term) -
              Number(normalize(keyOf(resource, a)) === term),
          )
      : resource.records;
    const page = Math.max(0, Number(url.searchParams.get("page") ?? 0) || 0);
    const size = Math.min(100, Math.max(1, Number(url.searchParams.get("size") ?? 20) || 20));
    return HttpResponse.json({
      content: matching.slice(page * size, page * size + size),
      page,
      size,
      totalElements: matching.length,
      totalPages: Math.ceil(matching.length / size),
    } satisfies Schemas["PageResponseResourceRecord"]);
  }),

  http.get(`${PATH}/export`, ({ params }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    return HttpResponse.json(resource.records);
  }),

  // A new record: generated from the fields, with what the body brings on top.
  http.post(PATH, async ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const body = await readJson<unknown>(request);
    if (body instanceof Response) return body;
    if (!isRecord(body)) return businessRule("The record must be an object");
    if (resource.records.length >= MAX_RECORDS) {
      return businessRule(`A resource keeps at most ${MAX_RECORDS} records`);
    }
    const [generated = {}] = generateRecords(resource.fields, 1, idsIn(resource.projectId));
    const record = { ...generated, [resource.idField]: nextId(resource), ...body };
    if (resource.records.some((other) => keyOf(resource, other) === keyOf(resource, record))) {
      return conflict(`A record already has ${resource.idField} ${keyOf(resource, record)}`);
    }
    resource.records.unshift(record);
    touch(resource);
    return HttpResponse.json(record, { status: 201 });
  }),

  http.get(`${PATH}/:recordId`, ({ params }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const record = resource.records.find(
      (candidate) => keyOf(resource, candidate) === params.recordId,
    );
    return record ? HttpResponse.json(record) : notFound("Record");
  }),

  http.put(`${PATH}/:recordId`, async ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const index = resource.records.findIndex(
      (record) => keyOf(resource, record) === params.recordId,
    );
    const current = resource.records[index];
    if (!current) return notFound("Record");
    const body = await readJson<unknown>(request);
    if (body instanceof Response) return body;
    if (!isRecord(body)) return businessRule("The record must be an object");
    const record = {
      ...body,
      [resource.idField]: body[resource.idField] ?? current[resource.idField],
    };
    if (
      resource.records.some(
        (other, at) => at !== index && keyOf(resource, other) === keyOf(resource, record),
      )
    ) {
      return conflict(`A record already has ${resource.idField} ${keyOf(resource, record)}`);
    }
    resource.records[index] = record;
    touch(resource);
    return HttpResponse.json(record);
  }),

  http.delete(`${PATH}/:recordId`, ({ params }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const before = resource.records.length;
    resource.records = resource.records.filter(
      (record) => keyOf(resource, record) !== params.recordId,
    );
    if (resource.records.length === before) return notFound("Record");
    touch(resource);
    return noContent();
  }),

  http.post(`${PATH}/bulk-delete`, async ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const body = await readJson<Partial<Schemas["DeleteRecordsRequest"]>>(request);
    if (body instanceof Response) return body;
    const ids = new Set((body.ids ?? []).map(String));
    const backup =
      ids.size > 0 ? autoSnapshot(resource.projectId, "DELETE_RECORDS", resource.name) : null;
    resource.records = resource.records.filter((record) => !ids.has(keyOf(resource, record)));
    touch(resource);
    return new HttpResponse(null, { status: 204, headers: snapshotHeader(backup) });
  }),

  http.post(`${PATH}/regenerate`, async ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const body = await readJson<Partial<Schemas["RegenerateRecordsRequest"]>>(request);
    if (body instanceof Response) return body;
    const count = Number(body.count);
    if (!Number.isInteger(count) || count < 0 || count > MAX_RECORDS) {
      return businessRule(`count must be between 0 and ${MAX_RECORDS}`);
    }
    const backup = autoSnapshot(resource.projectId, "REGENERATE", resource.name);
    resource.records = generateRecords(resource.fields, count, idsIn(resource.projectId));
    touch(resource);
    return HttpResponse.json(toDetail(resource), { headers: snapshotHeader(backup) });
  }),

  // Every record at once, as the JSON view and an import send them.
  http.put(PATH, async ({ params, request }) => {
    const resource = resourceOf(params);
    if (resource instanceof Response) return resource;
    const body = await readJson<unknown>(request);
    if (body instanceof Response) return body;
    const problem = validList(resource, body);
    if (problem) return businessRule(problem);
    const backup = autoSnapshot(resource.projectId, "IMPORT", resource.name);
    resource.records = Array.isArray(body) ? body.filter(isRecord) : [];
    touch(resource);
    return HttpResponse.json(toDetail(resource), { headers: snapshotHeader(backup) });
  }),
];

/** Tells the client which snapshot was taken before the change, so it can offer to undo it. */
function snapshotHeader(backup: { id: string } | null): Record<string, string> {
  return backup ? { [SNAPSHOT_HEADER]: backup.id } : {};
}
