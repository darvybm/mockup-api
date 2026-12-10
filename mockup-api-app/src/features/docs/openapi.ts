import { objectSchema } from "@/features/portability/asyncapi";
import { isOnRecord, METHOD_OF } from "@/features/resources/resource-routes";

import type { Docs, DocsAuth } from "./docs-model";

/*
 * An OpenAPI 3.1 document of a project's HTTP API: the routes of its resources, with a schema
 * made from their fields, and its p-endpoints, with each response as an example.
 */

type Json = Record<string, unknown>;

const SCHEME = "credentials";

function securityScheme(auth: DocsAuth): Json {
  switch (auth.type) {
    case "API_KEY":
      return { type: "apiKey", in: "header", name: auth.apiKeyHeader || "X-API-Key" };
    case "BEARER":
      return { type: "http", scheme: "bearer" };
    default:
      return { type: "http", scheme: "basic" };
  }
}

const schemaName = (name: string) =>
  name
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .replaceAll(/[^A-Za-z0-9]+(.)?/g, (_, next: string | undefined) => (next ?? "").toUpperCase())
    .replace(/^./, (first) => first.toUpperCase()) || "Record";

const contentOf = (contentType: string, example: unknown): Json => ({
  [contentType]: example === undefined ? {} : { example },
});

/** The project's HTTP API as an OpenAPI 3.1 document. */
export function toOpenApi(docs: Docs, baseUrl: string): Json {
  const paths: Record<string, Json> = {};
  const schemas: Json = {};
  const schemes: Json = {};
  const securityFor = (auth: DocsAuth | null) => {
    if (!auth || auth.type === "NONE") return { security: [] };
    const key = auth === docs.project.auth ? SCHEME : `${SCHEME}${auth.type}`;
    schemes[key] = securityScheme(auth);
    return { security: [{ [key]: [] }] };
  };
  const add = (path: string, method: string, operation: Json) => {
    const openPath = path;
    paths[openPath] = { ...paths[openPath], [method.toLowerCase()]: operation };
  };
  const projectAuth = docs.project.auth.type === "NONE" ? null : docs.project.auth;

  for (const resource of docs.resources) {
    const name = schemaName(resource.name);
    schemas[name] = objectSchema(resource.fields);
    const ref = { $ref: `#/components/schemas/${name}` };
    const listSchema =
      docs.project.responseEnvelope === "DATA_META"
        ? {
            type: "object",
            properties: { data: { type: "array", items: ref }, meta: { type: "object" } },
          }
        : { type: "array", items: ref };
    for (const operation of resource.operations) {
      const onRecord = isOnRecord(operation);
      const path = onRecord ? `${resource.basePath}/{id}` : resource.basePath;
      const withBody = operation === "CREATE" || operation === "REPLACE" || operation === "UPDATE";
      add(path, METHOD_OF[operation], {
        tags: [resource.name],
        summary: `${operation} ${resource.name}`,
        operationId: `${operation.toLowerCase()}${name}`,
        ...(onRecord
          ? { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }] }
          : {}),
        ...(withBody
          ? { requestBody: { required: true, content: { "application/json": { schema: ref } } } }
          : {}),
        responses:
          operation === "DELETE"
            ? { 204: { description: "Deleted" }, 404: { description: "Not found" } }
            : {
                [operation === "CREATE" ? 201 : 200]: {
                  description: "OK",
                  content: {
                    "application/json": {
                      schema: operation === "LIST" ? listSchema : ref,
                      ...(resource.sample && operation !== "LIST"
                        ? { example: resource.sample }
                        : {}),
                    },
                  },
                },
                ...(onRecord ? { 404: { description: "Not found" } } : {}),
                ...(withBody ? { 400: { description: "Invalid body" } } : {}),
              },
        ...securityFor(projectAuth),
      });
    }
  }

  for (const endpoint of docs.endpoints) {
    const responses: Json = {};
    for (const response of endpoint.responses) {
      if (responses[response.statusCode]) continue;
      let example: unknown = response.body ?? undefined;
      if (typeof example === "string" && response.contentType.includes("json")) {
        try {
          example = JSON.parse(example) as unknown;
        } catch {
          // A template or plain text stays as written.
        }
      }
      responses[response.statusCode] = {
        description: response.name,
        content: contentOf(response.contentType, example),
      };
    }
    const params = [...endpoint.pathTemplate.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema: { type: "string" },
    }));
    add(endpoint.pathTemplate, endpoint.method, {
      summary: endpoint.name,
      ...(endpoint.description ? { description: endpoint.description } : {}),
      operationId: `${endpoint.method.toLowerCase()}${schemaName(endpoint.pathTemplate)}`,
      ...(params.length > 0 ? { parameters: params } : {}),
      responses,
      ...securityFor(endpoint.auth),
    });
  }

  return {
    openapi: "3.1.0",
    info: {
      title: docs.project.name,
      version: "1.0.0",
      ...(docs.project.description ? { description: docs.project.description } : {}),
    },
    servers: [{ url: baseUrl }],
    paths,
    components: {
      schemas,
      ...(Object.keys(schemes).length > 0 ? { securitySchemes: schemes } : {}),
    },
  };
}
