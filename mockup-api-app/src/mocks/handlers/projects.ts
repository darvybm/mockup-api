import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";
import { MAX_AUTO_SNAPSHOTS } from "@/features/snapshots/api";

import { db } from "../db";
import {
  conflict,
  newId,
  noContent,
  notFound,
  nowIso,
  paginate,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import { currentScenario } from "../scenarios";
import type { StoredProject, StoredUser } from "../types";

type ProjectRequest = Partial<Schemas["ProjectRequest"]>;

type ProjectColor = NonNullable<Schemas["ProjectResponse"]["color"]>;

const COLORS: readonly ProjectColor[] = [
  "ORANGE",
  "AMBER",
  "LIME",
  "GREEN",
  "TEAL",
  "SKY",
  "BLUE",
  "INDIGO",
  "PURPLE",
  "PINK",
  "RED",
  "SLATE",
];

/** Same rule as the server: lowercase words joined by hyphens. */
const ICON_KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** A known palette color, or null (the real server answers 400 for an unknown one). */
const colorOf = (value: unknown): ProjectColor | null =>
  COLORS.find((color) => color === value) ?? null;
const iconOf = (value: unknown): string | null =>
  typeof value === "string" && value.length <= 40 && ICON_KEY.test(value) ? value : null;

export function toProject({ ownerId: _ownerId, ...project }: StoredProject) {
  project.endpointCount = db.state.endpoints.filter((e) => e.projectId === project.id).length;
  return project;
}

function toSummary(
  project: StoredProject,
): Schemas["ProjectSummaryResponse"] & { color: string | null; icon: string | null } {
  const { id, name, description, publicId, endpointCount, updatedAt, color, icon } =
    toProject(project);
  return {
    id,
    name,
    description,
    publicId,
    endpointCount,
    updatedAt,
    color: color ?? null,
    icon: icon ?? null,
  };
}

/** The signed-in user's project, mirroring the server's owner check (404 for other owners). */
export function ownedProject(user: StoredUser, id: string | readonly string[] | undefined) {
  return db.state.projects.find((project) => project.id === id && project.ownerId === user.id);
}

function validateProject(body: ProjectRequest) {
  return new Validator()
    .required("name", body.name)
    .maxLength("name", body.name, 100)
    .maxLength("description", body.description, 1000)
    .response();
}

function nameTaken(user: StoredUser, name: string, exceptId?: string) {
  return db.state.projects.some(
    (project) =>
      project.ownerId === user.id &&
      project.id !== exceptId &&
      project.name.toLowerCase() === name.trim().toLowerCase(),
  );
}

const randomPublicId = () => Math.random().toString(36).slice(2, 10).padEnd(8, "0");

export const projectHandlers = [
  http.get("/api/projects", ({ request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const owned =
      currentScenario() === "empty"
        ? []
        : db.state.projects.filter((project) => project.ownerId === user.id).map(toSummary);
    return HttpResponse.json(
      paginate(owned, new URL(request.url), ["name", "updatedAt"], {
        field: "updatedAt",
        direction: "desc",
      }),
    );
  }),

  http.post("/api/projects", async ({ request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const body = await readJson<ProjectRequest>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = validateProject(body);
    if (invalid) {
      return invalid;
    }
    const name = body.name?.trim() ?? "";
    if (nameTaken(user, name)) {
      return conflict(`A project named '${name}' already exists`);
    }

    const timestamp = nowIso();
    const project: StoredProject = {
      id: newId(),
      ownerId: user.id,
      name,
      description: body.description?.trim() || null,
      color: colorOf(body.color),
      icon: iconOf(body.icon),
      publicId: randomPublicId(),
      settings: {
        paginationStyle: "PAGE",
        responseEnvelope: "NONE",
        namingConvention: "CAMEL_CASE",
        errorFormat: "PROBLEM_DETAILS",
        corsEnabled: true,
        allowedOrigins: [],
        defaultDelayMs: 0,
        autoSnapshots: true,
        autoSnapshotsKeep: 10,
      },
      auth: {
        type: "NONE",
        apiKeyHeader: null,
        apiKeyConfigured: false,
        jwtSecretConfigured: false,
        basicUsername: null,
        basicPasswordConfigured: false,
      },
      endpointCount: 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.state.projects.push(project);
    db.commit();
    return HttpResponse.json(toProject(project), {
      status: 201,
      headers: { Location: `/api/projects/${project.id}` },
    });
  }),

  http.get("/api/projects/:id", ({ params }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    return project ? HttpResponse.json(toProject(project)) : notFound("Project");
  }),

  http.put("/api/projects/:id", async ({ params, request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    if (!project) {
      return notFound("Project");
    }
    const body = await readJson<ProjectRequest>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = validateProject(body);
    if (invalid) {
      return invalid;
    }
    const name = body.name?.trim() ?? "";
    if (nameTaken(user, name, project.id)) {
      return conflict(`A project named '${name}' already exists`);
    }
    project.name = name;
    project.description = body.description?.trim() || null;
    if (body.color !== undefined) {
      project.color = colorOf(body.color);
    }
    if (body.icon !== undefined) {
      project.icon = iconOf(body.icon);
    }
    project.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(toProject(project));
  }),

  http.delete("/api/projects/:id", ({ params }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    if (!project) {
      return notFound("Project");
    }
    db.state.projects = db.state.projects.filter((candidate) => candidate !== project);
    db.state.endpoints = db.state.endpoints.filter((endpoint) => endpoint.projectId !== project.id);
    db.state.resources = db.state.resources.filter((resource) => resource.projectId !== project.id);
    db.commit();
    return noContent();
  }),

  http.put("/api/projects/:id/settings", async ({ params, request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    if (!project) {
      return notFound("Project");
    }
    const body = await readJson<Schemas["ProjectSettingsRequest"]>(request);
    if (body instanceof Response) {
      return body;
    }
    const delay = body.defaultDelayMs ?? 0;
    const keep = body.autoSnapshotsKeep ?? project.settings.autoSnapshotsKeep;
    const invalid = new Validator()
      .required("paginationStyle", body.paginationStyle)
      .required("responseEnvelope", body.responseEnvelope)
      .required("namingConvention", body.namingConvention)
      .required("errorFormat", body.errorFormat)
      .check("defaultDelayMs", delay >= 0 && delay <= 30_000, "must be between 0 and 30000")
      .check(
        "autoSnapshotsKeep",
        Number.isInteger(keep) && keep >= 1 && keep <= MAX_AUTO_SNAPSHOTS,
        `must be between 1 and ${MAX_AUTO_SNAPSHOTS}`,
      )
      .response();
    if (invalid) {
      return invalid;
    }
    project.settings = {
      ...body,
      corsEnabled: body.corsEnabled ?? false,
      allowedOrigins: body.allowedOrigins ?? [],
      defaultDelayMs: delay,
      autoSnapshots: body.autoSnapshots ?? project.settings.autoSnapshots,
      autoSnapshotsKeep: keep,
    };
    project.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(toProject(project));
  }),

  http.put("/api/projects/:id/auth", async ({ params, request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    if (!project) {
      return notFound("Project");
    }
    const body = await readJson<Schemas["AuthSettingsRequest"]>(request);
    if (body instanceof Response) {
      return body;
    }
    const validator = new Validator().required("type", body.type);
    if (body.type === "API_KEY") {
      validator.required("apiKeyHeader", body.apiKeyHeader);
    }
    if (body.type === "BASIC") {
      validator.required("basicUsername", body.basicUsername);
    }
    const invalid = validator.response();
    if (invalid) {
      return invalid;
    }
    // Secrets are write-only: the API only reports whether each one is configured.
    const previous = project.auth;
    project.auth = {
      type: body.type,
      apiKeyHeader: body.type === "API_KEY" ? (body.apiKeyHeader ?? null) : null,
      apiKeyConfigured:
        body.type === "API_KEY" && (!!body.apiKeyValue || previous.apiKeyConfigured),
      jwtSecretConfigured:
        body.type === "BEARER" && (!!body.jwtSecret || previous.jwtSecretConfigured),
      basicUsername: body.type === "BASIC" ? (body.basicUsername ?? null) : null,
      basicPasswordConfigured:
        body.type === "BASIC" && (!!body.basicPassword || previous.basicPasswordConfigured),
    };
    project.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(toProject(project));
  }),

  http.post("/api/projects/:id/public-id", ({ params }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const project = ownedProject(user, params.id);
    if (!project) {
      return notFound("Project");
    }
    project.publicId = randomPublicId();
    project.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(toProject(project));
  }),
];
