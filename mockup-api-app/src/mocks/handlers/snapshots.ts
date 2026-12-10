import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";
import { MAX_AUTO_SNAPSHOTS } from "@/features/snapshots/api";

import { db } from "../db";
import {
  businessRule,
  newId,
  noContent,
  notFound,
  nowIso,
  problem,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import { snapshotStore, type SnapshotResourceData } from "../snapshot-store";
import type { StoredProject, StoredSnapshot } from "../types";
import { ownedProject } from "./projects";

type SnapshotAction = Schemas["SnapshotAction"];
type SnapshotFile = Schemas["SnapshotFile"];

const PATH = "/api/projects/:projectId/snapshots";
/** Most snapshots a project keeps, counting both kinds. */
export const MAX_SNAPSHOTS = 30;
const NAME_MAX = 80;
const DAY = 86_400_000;

function projectOf(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) return unauthorized();
  return ownedProject(user, projectId) ?? notFound("Project");
}

function snapshotOf(params: Record<string, string | readonly string[] | undefined>) {
  const project = projectOf(params.projectId);
  if (project instanceof Response) return project;
  const snapshot = db.state.snapshots.find(
    (candidate) => candidate.projectId === project.id && candidate.id === params.id,
  );
  return snapshot ? { project, snapshot } : notFound("Snapshot");
}

const toSummary = ({ projectId: _projectId, ...snapshot }: StoredSnapshot) => snapshot;

/** The records of every resource of the project, as they are now. */
function currentData(projectId: string): SnapshotResourceData[] {
  return db.state.resources
    .filter((resource) => resource.projectId === projectId)
    .map((resource) => ({
      name: resource.name,
      basePath: resource.basePath,
      idField: resource.idField,
      records: structuredClone(resource.records),
    }));
}

/** Saves a snapshot of the given data; automatic ones past the limit are dropped. */
function store(
  projectId: string,
  name: string,
  data: SnapshotResourceData[],
  extra: Partial<Pick<StoredSnapshot, "kind" | "action" | "actionTarget" | "createdAt">> = {},
): StoredSnapshot {
  const snapshot: StoredSnapshot = {
    id: newId(),
    projectId,
    name,
    kind: extra.kind ?? "MANUAL",
    action: extra.action ?? null,
    actionTarget: extra.actionTarget ?? null,
    createdAt: extra.createdAt ?? nowIso(),
    resourceCount: data.length,
    recordCount: data.reduce((sum, resource) => sum + resource.records.length, 0),
    sizeBytes: new TextEncoder().encode(JSON.stringify(data)).length,
  };
  snapshotStore.save(snapshot.id, data);
  db.state.snapshots.unshift(snapshot);
  const autos = db.state.snapshots.filter(
    (candidate) => candidate.projectId === projectId && candidate.kind === "AUTO",
  );
  const keep =
    db.state.projects.find((project) => project.id === projectId)?.settings.autoSnapshotsKeep ??
    MAX_AUTO_SNAPSHOTS;
  for (const old of autos.slice(keep)) remove(old);
  db.commit();
  return snapshot;
}

function remove(snapshot: StoredSnapshot) {
  db.state.snapshots = db.state.snapshots.filter((candidate) => candidate.id !== snapshot.id);
  snapshotStore.remove(snapshot.id);
}

/**
 * Takes a snapshot of the project before an action that replaces or deletes records, so it can
 * be undone, unless the project turned them off. The record handlers call it.
 */
export function autoSnapshot(projectId: string, action: SnapshotAction, target: string) {
  const project = db.state.projects.find((candidate) => candidate.id === projectId);
  if (project && !project.settings.autoSnapshots) return null;
  return store(projectId, target, currentData(projectId), {
    kind: "AUTO",
    action,
    actionTarget: target,
  });
}

/** A first visit finds two snapshots to show how they look: the starting data and a backup. */
function seedOnce(project: StoredProject) {
  const key = `mockupapi:snapshots-seeded-v2:${project.id}`;
  if (globalThis.localStorage?.getItem(key)) return;
  globalThis.localStorage?.setItem(key, "1");
  if (db.state.snapshots.some((snapshot) => snapshot.projectId === project.id)) return;
  const data = currentData(project.id);
  if (data.length === 0) return;
  const biggest = data.toSorted((a, b) => b.records.length - a.records.length)[0];
  store(project.id, "Datos iniciales", data, { createdAt: project.createdAt });
  if (biggest) {
    store(project.id, biggest.name, data, {
      kind: "AUTO",
      action: "REGENERATE",
      actionTarget: biggest.name,
      createdAt: new Date(Date.now() - DAY).toISOString(),
    });
  }
}

const recordKey = (record: Record<string, unknown>, idField: string) => {
  const id = record[idField];
  return typeof id === "string" || typeof id === "number" ? String(id) : JSON.stringify(id ?? "");
};

const isSnapshotFile = (value: unknown): value is SnapshotFile =>
  typeof value === "object" &&
  value !== null &&
  "format" in value &&
  value.format === "mockupapi.snapshot" &&
  "resources" in value &&
  Array.isArray(value.resources);

const isRecordList = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) &&
  value.every((item) => item !== null && typeof item === "object" && !Array.isArray(item));

export const snapshotHandlers = [
  http.get(PATH, ({ params }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    seedOnce(project);
    return HttpResponse.json(
      db.state.snapshots
        .filter((snapshot) => snapshot.projectId === project.id)
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map(toSummary),
    );
  }),

  http.post(PATH, async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<Partial<Schemas["SnapshotRequest"]>>(request);
    if (body instanceof Response) return body;
    const name = body.name?.trim() ?? "";
    const invalid = new Validator()
      .required("name", name)
      .maxLength("name", name, NAME_MAX)
      .response();
    if (invalid) return invalid;
    if (db.state.snapshots.filter((s) => s.projectId === project.id).length >= MAX_SNAPSHOTS) {
      return businessRule(`a project keeps at most ${MAX_SNAPSHOTS} snapshots`);
    }
    return HttpResponse.json(toSummary(store(project.id, name, currentData(project.id))), {
      status: 201,
    });
  }),

  http.post(`${PATH}/import`, async ({ params, request }) => {
    const project = projectOf(params.projectId);
    if (project instanceof Response) return project;
    const body = await readJson<unknown>(request);
    if (body instanceof Response) return body;
    if (!isSnapshotFile(body)) {
      return problem(400, "validation-error", "Invalid request", "The file is not a snapshot");
    }
    if (db.state.snapshots.filter((s) => s.projectId === project.id).length >= MAX_SNAPSHOTS) {
      return businessRule(`a project keeps at most ${MAX_SNAPSHOTS} snapshots`);
    }
    const data: SnapshotResourceData[] = [];
    for (const resource of body.resources) {
      if (typeof resource.basePath !== "string" || !isRecordList(resource.records)) {
        return problem(400, "validation-error", "Invalid request", "The file is not a snapshot");
      }
      const current = db.state.resources.find(
        (candidate) =>
          candidate.projectId === project.id && candidate.basePath === resource.basePath,
      );
      data.push({
        name: typeof resource.name === "string" ? resource.name : resource.basePath,
        basePath: resource.basePath,
        idField: current?.idField ?? "id",
        records: resource.records,
      });
    }
    const name = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Importado";
    return HttpResponse.json(toSummary(store(project.id, name.slice(0, NAME_MAX), data)), {
      status: 201,
    });
  }),

  http.patch(`${PATH}/:id`, async ({ params, request }) => {
    const found = snapshotOf(params);
    if (found instanceof Response) return found;
    const body = await readJson<Partial<Schemas["SnapshotRequest"]>>(request);
    if (body instanceof Response) return body;
    const name = body.name?.trim() ?? "";
    const invalid = new Validator()
      .required("name", name)
      .maxLength("name", name, NAME_MAX)
      .response();
    if (invalid) return invalid;
    // Named by hand, it is no longer a backup that can be dropped.
    Object.assign(found.snapshot, { name, kind: "MANUAL", action: null, actionTarget: null });
    db.commit();
    return HttpResponse.json(toSummary(found.snapshot));
  }),

  http.delete(`${PATH}/:id`, ({ params }) => {
    const found = snapshotOf(params);
    if (found instanceof Response) return found;
    remove(found.snapshot);
    db.commit();
    return noContent();
  }),

  http.post(`${PATH}/:id/restore`, async ({ params }) => {
    const found = snapshotOf(params);
    if (found instanceof Response) return found;
    const data = await snapshotStore.load(found.snapshot.id);
    if (!data) return businessRule("the records of this snapshot are no longer available");
    const backup = autoSnapshot(found.project.id, "RESTORE", found.snapshot.name);
    let restoredRecords = 0;
    for (const saved of data) {
      const resource = db.state.resources.find(
        (candidate) =>
          candidate.projectId === found.project.id && candidate.basePath === saved.basePath,
      );
      if (!resource) continue;
      resource.records = structuredClone(saved.records);
      resource.recordCount = resource.records.length;
      resource.updatedAt = nowIso();
      restoredRecords += resource.records.length;
    }
    db.commit();
    return HttpResponse.json({ restoredRecords, backup: backup ? toSummary(backup) : null });
  }),

  http.get(`${PATH}/:id/compare`, async ({ params }) => {
    const found = snapshotOf(params);
    if (found instanceof Response) return found;
    const data = (await snapshotStore.load(found.snapshot.id)) ?? [];
    const resources = db.state.resources.filter(
      (resource) => resource.projectId === found.project.id,
    );
    const diffs: Schemas["SnapshotResourceDiff"][] = data.map((saved) => {
      const resource = resources.find((candidate) => candidate.basePath === saved.basePath);
      if (!resource) {
        return {
          resourceId: null,
          name: saved.name,
          basePath: saved.basePath,
          status: "ONLY_IN_SNAPSHOT",
          added: 0,
          removed: 0,
          changed: 0,
          snapshotCount: saved.records.length,
          currentCount: 0,
        };
      }
      const before = new Map(saved.records.map((r) => [recordKey(r, saved.idField), r]));
      const now = new Map(resource.records.map((r) => [recordKey(r, resource.idField), r]));
      let added = 0;
      let changed = 0;
      for (const [key, record] of now) {
        const old = before.get(key);
        if (!old) added += 1;
        else if (JSON.stringify(old) !== JSON.stringify(record)) changed += 1;
      }
      const removed = [...before.keys()].filter((key) => !now.has(key)).length;
      return {
        resourceId: resource.id,
        name: resource.name,
        basePath: resource.basePath,
        status: added + removed + changed === 0 ? "SAME" : "CHANGED",
        added,
        removed,
        changed,
        snapshotCount: saved.records.length,
        currentCount: resource.records.length,
      };
    });
    for (const resource of resources) {
      if (data.some((saved) => saved.basePath === resource.basePath)) continue;
      diffs.push({
        resourceId: resource.id,
        name: resource.name,
        basePath: resource.basePath,
        status: "ONLY_NOW",
        added: resource.records.length,
        removed: 0,
        changed: 0,
        snapshotCount: 0,
        currentCount: resource.records.length,
      });
    }
    return HttpResponse.json({ resources: diffs });
  }),

  http.get(`${PATH}/:id/export`, async ({ params }) => {
    const found = snapshotOf(params);
    if (found instanceof Response) return found;
    const data = await snapshotStore.load(found.snapshot.id);
    if (!data) return businessRule("the records of this snapshot are no longer available");
    const file: SnapshotFile = {
      format: "mockupapi.snapshot",
      version: 1,
      name: found.snapshot.name,
      createdAt: found.snapshot.createdAt,
      resources: data.map(({ name, basePath, records }) => ({ name, basePath, records })),
    };
    return HttpResponse.json(file);
  }),
];
