import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  businessRule,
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
import type { Endpoint, StoredProject } from "../types";
import { ownedProject } from "./projects";

type EndpointRequest = Partial<Schemas["EndpointRequest"]>;

/** Same limit as Project.MAX_ENDPOINTS on the server. */
const MAX_ENDPOINTS = 200;
const PATH_TEMPLATE =
  /^\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z][A-Za-z0-9_]*\})?(?:\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z][A-Za-z0-9_]*\}))*$/;

/** Routes that differ only in parameter names are the same route (`/books/{id}` = `/books/{x}`). */
const routeKey = (path: string) => path.replace(/\{[^}]+\}/g, "{}");

function toSummary(endpoint: Endpoint): Schemas["EndpointSummaryResponse"] {
  const { id, name, method, pathTemplate, enabled, expiresAt, responses, updatedAt } = endpoint;
  return {
    id,
    name,
    method,
    pathTemplate,
    enabled,
    expiresAt,
    responseCount: responses.length,
    updatedAt,
  };
}

function findEndpoint(project: StoredProject, id: string | readonly string[] | undefined) {
  return db.state.endpoints.find((e) => e.projectId === project.id && e.id === id);
}

function routeTaken(project: StoredProject, method: string, path: string, exceptId?: string) {
  return db.state.endpoints.some(
    (e) =>
      e.projectId === project.id &&
      e.id !== exceptId &&
      e.method === method &&
      routeKey(e.pathTemplate) === routeKey(path),
  );
}

function validateEndpoint(body: EndpointRequest) {
  const responses = body.responses ?? [];
  const validator = new Validator()
    .required("name", body.name)
    .maxLength("name", body.name, 100)
    .maxLength("description", body.description, 1000)
    .required("method", body.method)
    .required("pathTemplate", body.pathTemplate)
    .maxLength("pathTemplate", body.pathTemplate, 255)
    .check(
      "pathTemplate",
      !body.pathTemplate || PATH_TEMPLATE.test(body.pathTemplate),
      "must start with '/' and use segments such as /books/{id}",
    )
    .check(
      "responses",
      responses.length > 0 && responses.length <= 20,
      "size must be between 1 and 20",
    )
    .check(
      "responses",
      responses.filter((response) => response.defaultResponse).length === 1,
      "must contain exactly one default response",
    );
  responses.forEach((response, index) => {
    validator
      .required(`responses[${index}].name`, response.name)
      .required(`responses[${index}].contentType`, response.contentType);
  });
  if (body.authMode === "CUSTOM") {
    validator.check(
      "auth.type",
      !!body.auth && body.auth.type !== "NONE",
      "is required for custom authentication",
    );
  }
  return validator.response();
}

/**
 * The endpoint's own authentication as the API returns it: secrets are write-only, so it only
 * says whether each one is set, keeping the previous ones that the request leaves out.
 */
function customAuth(body: EndpointRequest, base?: Endpoint): Endpoint["auth"] {
  const auth = body.auth;
  if (body.authMode !== "CUSTOM" || !auth) return null;
  const previous = base?.auth?.type === auth.type ? base.auth : null;
  return {
    type: auth.type,
    apiKeyHeader: auth.type === "API_KEY" ? (auth.apiKeyHeader ?? null) : null,
    apiKeyConfigured:
      auth.type === "API_KEY" && (!!auth.apiKeyValue || !!previous?.apiKeyConfigured),
    jwtSecretConfigured:
      auth.type === "BEARER" && (!!auth.jwtSecret || !!previous?.jwtSecretConfigured),
    basicUsername: auth.type === "BASIC" ? (auth.basicUsername ?? null) : null,
    basicPasswordConfigured:
      auth.type === "BASIC" && (!!auth.basicPassword || !!previous?.basicPasswordConfigured),
  };
}

function buildEndpoint(project: StoredProject, body: EndpointRequest, base?: Endpoint): Endpoint {
  const timestamp = nowIso();
  return {
    id: base?.id ?? newId(),
    projectId: project.id,
    name: body.name?.trim() ?? "",
    description: body.description?.trim() || null,
    method: body.method ?? "GET",
    pathTemplate: body.pathTemplate ?? "/",
    enabled: body.enabled ?? false,
    expiresAt: body.expiresAt ?? null,
    authMode: body.authMode ?? "INHERIT",
    auth: customAuth(body, base),
    responses: (body.responses ?? []).map((response) => ({
      id: newId(),
      name: response.name,
      defaultResponse: response.defaultResponse ?? false,
      priority: response.priority ?? 0,
      matchMode: response.matchMode ?? "ALL",
      statusCode: response.statusCode ?? 200,
      contentType: response.contentType,
      headers: response.headers ?? {},
      body: response.body ?? null,
      templated: response.templated ?? false,
      delayMinMs: response.delayMinMs ?? 0,
      delayMaxMs: response.delayMaxMs ?? 0,
      failureRate: response.failureRate ?? 0,
      failureStatusCode: response.failureStatusCode ?? 500,
      rules: (response.rules ?? []).map(({ source, key, operator, value }) => ({
        id: newId(),
        source,
        key,
        operator,
        value: value ?? null,
      })),
    })),
    createdAt: base?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}

function touch(project: StoredProject) {
  project.updatedAt = nowIso();
  db.commit();
}

/** Resolves the session and the project, or the error answer the server would give. */
function context(projectId: string | readonly string[] | undefined) {
  const user = sessionUser();
  if (!user) {
    return unauthorized();
  }
  return ownedProject(user, projectId) ?? notFound("Project");
}

export const endpointHandlers = [
  http.get("/api/projects/:projectId/endpoints", ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const endpoints =
      currentScenario() === "empty"
        ? []
        : db.state.endpoints.filter((e) => e.projectId === project.id).map(toSummary);
    return HttpResponse.json(
      paginate(endpoints, new URL(request.url), ["name", "method", "pathTemplate", "updatedAt"], {
        field: "pathTemplate",
        direction: "asc",
      }),
    );
  }),

  http.post("/api/projects/:projectId/endpoints", async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const body = await readJson<EndpointRequest>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = validateEndpoint(body);
    if (invalid) {
      return invalid;
    }
    if (db.state.endpoints.filter((e) => e.projectId === project.id).length >= MAX_ENDPOINTS) {
      return businessRule(`A project can have at most ${MAX_ENDPOINTS} endpoints`);
    }
    if (routeTaken(project, body.method ?? "", body.pathTemplate ?? "")) {
      return conflict(`${body.method} ${body.pathTemplate} already exists in this project`);
    }
    const endpoint = buildEndpoint(project, body);
    db.state.endpoints.push(endpoint);
    touch(project);
    return HttpResponse.json(endpoint, {
      status: 201,
      headers: { Location: `/api/projects/${project.id}/endpoints/${endpoint.id}` },
    });
  }),

  http.get("/api/projects/:projectId/endpoints/:id", ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const endpoint = findEndpoint(project, params.id);
    return endpoint ? HttpResponse.json(endpoint) : notFound("Endpoint");
  }),

  http.put("/api/projects/:projectId/endpoints/:id", async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const existing = findEndpoint(project, params.id);
    if (!existing) {
      return notFound("Endpoint");
    }
    const body = await readJson<EndpointRequest>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = validateEndpoint(body);
    if (invalid) {
      return invalid;
    }
    if (routeTaken(project, body.method ?? "", body.pathTemplate ?? "", existing.id)) {
      return conflict(`${body.method} ${body.pathTemplate} already exists in this project`);
    }
    const updated = buildEndpoint(project, body, existing);
    db.state.endpoints = db.state.endpoints.map((e) => (e === existing ? updated : e));
    touch(project);
    return HttpResponse.json(updated);
  }),

  http.patch("/api/projects/:projectId/endpoints/:id", async ({ params, request }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const endpoint = findEndpoint(project, params.id);
    if (!endpoint) {
      return notFound("Endpoint");
    }
    const body = await readJson<Partial<Schemas["EndpointStatusRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    endpoint.enabled = body.enabled ?? endpoint.enabled;
    endpoint.updatedAt = nowIso();
    touch(project);
    return HttpResponse.json(endpoint);
  }),

  http.delete("/api/projects/:projectId/endpoints/:id", ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const endpoint = findEndpoint(project, params.id);
    if (!endpoint) {
      return notFound("Endpoint");
    }
    db.state.endpoints = db.state.endpoints.filter((e) => e !== endpoint);
    touch(project);
    return noContent();
  }),

  http.post("/api/projects/:projectId/endpoints/:id/duplicate", ({ params }) => {
    const project = context(params.projectId);
    if (project instanceof Response) {
      return project;
    }
    const source = findEndpoint(project, params.id);
    if (!source) {
      return notFound("Endpoint");
    }
    let suffix = 1;
    let path = `${source.pathTemplate}-copy`;
    while (routeTaken(project, source.method, path)) {
      suffix += 1;
      path = `${source.pathTemplate}-copy-${suffix}`;
    }
    const timestamp = nowIso();
    const copy: Endpoint = {
      ...structuredClone(source),
      id: newId(),
      name: `${source.name} (copia)`,
      pathTemplate: path,
      enabled: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.state.endpoints.push(copy);
    touch(project);
    return HttpResponse.json(copy, { status: 201 });
  }),
];
