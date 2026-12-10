import type { TFunction } from "i18next";

import type { HttpMethod } from "@/features/endpoints/api";
import { ruleSentence } from "@/features/endpoints/editor/rule-summary";
import type { ResourceField } from "@/features/resources/resource-fields";
import {
  bodyOf,
  listParamsOf,
  METHOD_OF,
  pagingHeaderOf,
  responseOf,
  routeOf,
  sampleOf,
  STATUSES,
} from "@/features/resources/resource-routes";
import type { Schemas } from "@/lib/api/client";

/*
 * The docs of a project as a list of sections, each with operations: what the page shows and the
 * examples are made from, the same for the project's own page and the shared one.
 */

export type Docs = Schemas["DocsResponse"];
export type DocsAuth = Schemas["DocsAuth"];

export interface DocParam {
  name: string;
  in: "path" | "query";
  type: string;
  description: string;
}

export interface DocResponse {
  status: number;
  description: string;
  /** The body, or undefined when there is none. */
  example?: unknown;
}

interface BaseOperation {
  /** Anchor in the page: "resource-captures-list". */
  id: string;
  title: string;
  description: string | null;
}

export interface HttpOperation extends BaseOperation {
  kind: "http";
  method: HttpMethod;
  path: string;
  auth: DocsAuth | null;
  params: DocParam[];
  /** A body to send, or null for none. */
  body: Record<string, unknown> | null;
  responses: DocResponse[];
}

export interface StreamOperation extends BaseOperation {
  kind: "stream";
  path: string;
  channel: Schemas["StreamChannel"];
  eventsPerMinute: number;
  fields: ResourceField[];
  sample: Record<string, unknown>;
}

export interface WebhookOperation extends BaseOperation {
  kind: "webhook";
  method: string;
  eventType: string;
  trigger: Schemas["WebhookTrigger"];
  signature: Docs["webhooks"][number]["signature"];
  sample: unknown;
}

export type DocOperation = HttpOperation | StreamOperation | WebhookOperation;

export interface DocItem {
  id: string;
  title: string;
  icon: string | null;
  /** The fields of what it handles, shown as a table before its operations. */
  fields: ResourceField[];
  operations: DocOperation[];
}

export interface DocSection {
  key: "resources" | "endpoints" | "streams" | "webhooks";
  items: DocItem[];
}

const slug = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "") || "x";

const pathParams = (path: string, t: TFunction): DocParam[] =>
  [...path.matchAll(/\{([^}]+)\}/g)].map(([, name = ""]) => ({
    name,
    in: "path",
    type: t("resources.types.STRING"),
    description: t("docs.pathParam"),
  }));

function parseBody(body: string | null, contentType: string): unknown {
  if (body === null || body === "") return undefined;
  if (!contentType.includes("json")) return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}

function resourceItem(resource: Docs["resources"][number], docs: Docs, t: TFunction): DocItem {
  const sample = sampleOf(resource.fields, resource.sample ?? undefined);
  const idField = resource.fields.find((field) => field.name === resource.idField);
  const list = {
    paginationStyle: docs.project.paginationStyle,
    responseEnvelope: docs.project.responseEnvelope,
    pageSize: resource.defaultPageSize,
    total: 120,
  };
  const base = `resource-${slug(resource.basePath)}`;
  const auth = docs.project.auth.type === "NONE" ? null : docs.project.auth;
  return {
    id: base,
    title: resource.name,
    icon: resource.icon,
    fields: resource.fields,
    operations: resource.operations.map((operation): HttpOperation => {
      const path = routeOf(resource.basePath, operation);
      const params: DocParam[] =
        operation === "LIST"
          ? listParamsOf(resource.fields, resource.idField, list).map((param) => ({
              name: param.name,
              in: "query",
              type: t("resources.types.STRING"),
              description: t(`resources.crud.query.${param.key}`, { example: param.example }),
            }))
          : path.includes("{id}")
            ? [
                {
                  name: "id",
                  in: "path",
                  type: t(`resources.types.${idField?.type ?? "STRING"}`),
                  description: t("resources.crud.idParam", {
                    field: resource.idField,
                    type: t(`resources.types.${idField?.type ?? "STRING"}`).toLowerCase(),
                  }),
                },
              ]
            : [];
      return {
        kind: "http",
        id: `${base}-${operation.toLowerCase()}`,
        title: t(`resources.operations.${operation}`),
        description: t(`resources.crud.descriptions.${operation}`),
        method: METHOD_OF[operation],
        path,
        auth,
        params,
        body: bodyOf(operation, sample, resource.idField, resource.fields),
        responses: STATUSES[operation].map((status) => {
          const success = status < 300;
          const example = success ? responseOf(operation, sample, list) : undefined;
          const doc: DocResponse = {
            status,
            description:
              operation === "LIST"
                ? list.responseEnvelope === "DATA_META"
                  ? t("resources.crud.status.listMeta")
                  : t("resources.crud.status.list", {
                      header: pagingHeaderOf(list.paginationStyle),
                    })
                : t(`resources.crud.status.${status}`),
          };
          if (example !== null && example !== undefined) doc.example = example;
          return doc;
        }),
      };
    }),
  };
}

function endpointItem(endpoint: Docs["endpoints"][number], t: TFunction): DocItem {
  const id = `endpoint-${slug(`${endpoint.method} ${endpoint.pathTemplate}`)}`;
  const ordered = endpoint.responses.toSorted((a, b) =>
    a.defaultResponse === b.defaultResponse ? a.priority - b.priority : a.defaultResponse ? -1 : 1,
  );
  const operation: HttpOperation = {
    kind: "http",
    id,
    title: endpoint.name,
    description: endpoint.description,
    method: endpoint.method,
    path: endpoint.pathTemplate,
    auth: endpoint.auth,
    params: pathParams(endpoint.pathTemplate, t),
    body: ["POST", "PUT", "PATCH"].includes(endpoint.method) ? {} : null,
    responses: ordered.map((response) => {
      const joiner = ` ${t(response.matchMode === "ALL" ? "editor.summary.and" : "editor.summary.or")} `;
      const condition = response.rules
        .map(({ source, key, operator, value }) =>
          ruleSentence({ source, key, operator, value: value ?? "" }, t),
        )
        .join(joiner);
      const when = response.defaultResponse
        ? t("docs.defaultResponse")
        : condition
          ? `${t("editor.summary.if")} ${condition}`
          : t("editor.summary.noRules");
      const example = parseBody(response.body, response.contentType);
      const doc: DocResponse = {
        status: response.statusCode,
        description: `${response.name}. ${when}.`,
      };
      if (example !== undefined) doc.example = example;
      return doc;
    }),
  };
  return { id, title: endpoint.name, icon: null, fields: [], operations: [operation] };
}

function streamItem(stream: Docs["streams"][number], t: TFunction): DocItem {
  const id = `stream-${slug(stream.path)}`;
  return {
    id,
    title: stream.name,
    icon: stream.icon,
    fields: stream.fields,
    operations: [
      {
        kind: "stream",
        id: `${id}-connect`,
        title: t("docs.streams.connect"),
        description: t(`docs.streams.channel.${stream.channel}`),
        path: stream.path,
        channel: stream.channel,
        eventsPerMinute: stream.eventsPerMinute,
        fields: stream.fields,
        sample: stream.sample,
      },
    ],
  };
}

function webhookItem(webhook: Docs["webhooks"][number], index: number, t: TFunction): DocItem {
  const id = `webhook-${slug(webhook.name)}-${index}`;
  return {
    id,
    title: webhook.name,
    icon: webhook.icon,
    fields: [],
    operations: [
      {
        kind: "webhook",
        id: `${id}-event`,
        title: webhook.eventType,
        description: t("docs.webhooks.description", { method: webhook.method }),
        method: webhook.method,
        eventType: webhook.eventType,
        trigger: webhook.trigger,
        signature: webhook.signature,
        sample: webhook.sample,
      },
    ],
  };
}

/** The sections of the docs, in the order the page shows them; empty ones are left out. */
export function sectionsOf(docs: Docs, t: TFunction): DocSection[] {
  const sections: DocSection[] = [
    { key: "resources", items: docs.resources.map((resource) => resourceItem(resource, docs, t)) },
    { key: "endpoints", items: docs.endpoints.map((endpoint) => endpointItem(endpoint, t)) },
    { key: "streams", items: docs.streams.map((stream) => streamItem(stream, t)) },
    {
      key: "webhooks",
      items: docs.webhooks.map((webhook, index) => webhookItem(webhook, index, t)),
    },
  ];
  return sections.filter((section) => section.items.length > 0);
}
