import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";

import type { Schemas } from "@/lib/api/client";

/*
 * The MockupAPI document: one format to export and import every piece of a project, or the whole
 * of it, as JSON or YAML. Pieces point to each other by path or name, never by id, so a document
 * from one project works in another; secrets are never written.
 *
 *   mockupapi: 1
 *   kind: resource
 *   spec: { name: Capturas, basePath: /captures, fields: [...] }
 *   records: [...]
 */

export const DOCUMENT_VERSION = 1;

export type PortableKind = Schemas["PortableKind"];
export type PortableFormat = Schemas["PortableFormat"];
export type PieceKind = Exclude<PortableKind, "project">;

/** The order pieces are created in, so what they point to exists first. */
export const PIECE_ORDER: readonly PieceKind[] = [
  "connection",
  "resource",
  "endpoint",
  "stream",
  "webhook",
  "scenario",
  "sequence",
];

type AuthSettings = Schemas["AuthSettingsRequest"];
/** Auth without its secret values, which are set again after importing. */
export type PortableAuth = Pick<AuthSettings, "type" | "apiKeyHeader" | "basicUsername">;

export type ResourceSpec = Omit<Schemas["ResourceRequest"], "records"> & {
  /** Where changes to its records are announced; left out when there are none. */
  destinations?: DestinationSpec[];
};
export type DestinationSpec = Omit<Schemas["DestinationRequest"], "connectionId"> & {
  /** The connection's name. */
  connection: string;
};
export type EndpointSpec = Omit<Schemas["EndpointRequest"], "auth"> & {
  auth?: PortableAuth | null;
};
export type StreamSpec = Schemas["StreamUpdateRequest"] & {
  status: Schemas["StreamStatus"];
  destinations: DestinationSpec[];
};
type WebhookTrigger = Schemas["WebhookTrigger"];
/** A stream trigger points to the stream by path. */
export type PortableTrigger =
  | Exclude<WebhookTrigger, { kind: "STREAM" }>
  | { kind: "STREAM"; streamPath: string; eventType: string | null };
export type WebhookSpec = Omit<Schemas["WebhookUpdateRequest"], "trigger" | "signature"> & {
  status: Schemas["WebhookStatus"];
  trigger: PortableTrigger;
  signature: Omit<Schemas["WebhookSignature"], "secret">;
  /** Queues and services that also get its deliveries; left out when there are none. */
  destinations?: DestinationSpec[];
};
export type ScenarioSpec = Pick<
  Schemas["ScenarioUpdateRequest"],
  "name" | "slug" | "network" | "auth"
> & {
  data: { source: "TEMPLATE" | "CURRENT"; template: Schemas["ScenarioTemplate"] | null } | null;
  /** Each forced response, by its endpoint ("GET /pokemon/{id}") and response name. */
  endpoints: { endpoint: string; response: string }[];
  streams: (Omit<Schemas["ScenarioStreamOverride"], "streamId"> & { streamPath: string })[];
  webhooks: (Omit<Schemas["ScenarioWebhookOverride"], "webhookId"> & { webhook: string })[];
};
/** A sequence's steps point to their scenarios by slug; null is the project as it is. */
export type SequenceSpec = Pick<Schemas["ScenarioSequenceRequest"], "name" | "loop"> & {
  steps: { scenario: string | null; seconds: number }[];
};
export type ConnectionSpec = Pick<Schemas["ConnectionRequest"], "name" | "kind" | "settings">;
export type ProjectSpec = Pick<
  Schemas["ProjectRequest"],
  "name" | "description" | "color" | "icon"
> & {
  /** Null when the document does not carry them, as one made from another standard. */
  settings: Schemas["ProjectSettingsRequest"] | null;
};

export type PortableItem =
  | { kind: "resource"; spec: ResourceSpec; records?: Record<string, unknown>[] }
  | { kind: "endpoint"; spec: EndpointSpec }
  | { kind: "stream"; spec: StreamSpec }
  | { kind: "webhook"; spec: WebhookSpec }
  | { kind: "scenario"; spec: ScenarioSpec }
  | { kind: "sequence"; spec: SequenceSpec }
  | { kind: "connection"; spec: ConnectionSpec };

export type PortableDocument = { mockupapi: typeof DOCUMENT_VERSION } & (
  PortableItem | { kind: "project"; spec: ProjectSpec; items: PortableItem[] }
);

/*
 * The shape checked when reading: the envelope and what tells each piece apart. Everything else
 * in a spec is checked by the same rules that create the piece, field by field.
 */
const named = z.object({ name: z.string().min(1) }).passthrough();
const pathed = (key: string) =>
  z.object({ name: z.string().min(1), [key]: z.string().startsWith("/") }).passthrough();

const ITEM = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("resource"),
    spec: pathed("basePath"),
    records: z.array(z.record(z.string(), z.unknown())).optional(),
  }),
  z.object({
    kind: z.literal("endpoint"),
    spec: pathed("pathTemplate").extend({
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]),
    }),
  }),
  z.object({ kind: z.literal("stream"), spec: pathed("path") }),
  z.object({ kind: z.literal("webhook"), spec: named }),
  z.object({ kind: z.literal("scenario"), spec: named.extend({ slug: z.string().min(1) }) }),
  z.object({ kind: z.literal("sequence"), spec: named.extend({ steps: z.array(z.unknown()) }) }),
  z.object({ kind: z.literal("connection"), spec: named.extend({ kind: z.string().min(1) }) }),
]);

const DOCUMENT = z.intersection(
  z.object({ mockupapi: z.literal(DOCUMENT_VERSION) }),
  z.union([ITEM, z.object({ kind: z.literal("project"), spec: named, items: z.array(ITEM) })]),
);

export interface DocumentIssue {
  /** Where, such as "items.3.spec.basePath"; empty for the whole document. */
  path: string;
  message: string;
}

export type ParsedDocument =
  | { ok: true; format: PortableFormat; document: PortableDocument }
  | { ok: false; format: PortableFormat | null; issues: DocumentIssue[] };

/**
 * Reads a document written as JSON or YAML; JSON is told apart by its first character. `convert`
 * turns documents of other standards, such as AsyncAPI, into a MockupAPI one, or returns null.
 */
export function parseDocument(
  content: string,
  convert?: (raw: unknown) => PortableDocument | null,
): ParsedDocument {
  const text = content.trim();
  if (!text) return { ok: false, format: null, issues: [{ path: "", message: "empty" }] };
  const format: PortableFormat = text.startsWith("{") ? "JSON" : "YAML";
  let raw: unknown;
  try {
    raw = format === "JSON" ? JSON.parse(text) : parseYaml(text);
  } catch (error) {
    return {
      ok: false,
      format,
      issues: [{ path: "", message: error instanceof Error ? error.message : String(error) }],
    };
  }
  const converted = convert?.(raw);
  if (converted) return { ok: true, format, document: converted };
  const checked = DOCUMENT.safeParse(raw);
  if (!checked.success) {
    return {
      ok: false,
      format,
      issues: checked.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    };
  }
  // The checked shape is the envelope; the specs are checked when each piece is created.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return { ok: true, format, document: raw as PortableDocument };
}

/** Writes a document as pretty JSON or as YAML. */
export function serializeDocument(document: unknown, format: PortableFormat) {
  return format === "JSON"
    ? `${JSON.stringify(document, null, 2)}\n`
    : stringifyYaml(document, { lineWidth: 0 });
}

/** The pieces a document carries, the project's included. */
export const piecesOf = (document: PortableDocument): PortableItem[] =>
  document.kind === "project" ? document.items : [document];

/** What tells a piece apart in a project: its path, method and path, slug or name. */
export function refOf(item: PortableItem): string {
  switch (item.kind) {
    case "resource":
      return item.spec.basePath;
    case "endpoint":
      return `${item.spec.method} ${item.spec.pathTemplate}`;
    case "stream":
      return item.spec.path;
    case "scenario":
      return item.spec.slug;
    default:
      return item.spec.name;
  }
}

export const keyOf = (item: PortableItem) => `${item.kind}:${refOf(item)}`;

/** A file name from a piece's name: "Capturas" gives "capturas.mockupapi.yaml". */
export function fileNameOf(name: string, format: PortableFormat, standard = "mockupapi") {
  const base =
    name
      .normalize("NFD")
      .replaceAll(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-+|-+$/g, "") || "mockupapi";
  return `${base}.${standard}.${format === "JSON" ? "json" : "yaml"}`;
}

const indentOf = (line: string) => line.length - line.trimStart().length;

/**
 * Where each resource's records sit in a serialized document, JSON or YAML, so a preview can show
 * them folded: from the end of the `records` line to the end of the list.
 */
export function recordsRanges(text: string): { from: number; to: number; count: number }[] {
  const lines = text.split("\n");
  const starts: number[] = [];
  let offset = 0;
  for (const line of lines) {
    starts.push(offset);
    offset += line.length + 1;
  }
  const ranges: { from: number; to: number; count: number }[] = [];
  lines.forEach((line, index) => {
    const json = /^\s*"records": \[$/.test(line);
    const yaml = /^\s*records:\s*$/.test(line);
    if (!json && !yaml) return;
    const indent = indentOf(line);
    let last = index;
    let count = 0;
    for (let next = index + 1; next < lines.length; next += 1) {
      const current = lines[next] ?? "";
      if (json) {
        if (indentOf(current) === indent && current.trim().startsWith("]")) {
          // Up to the closing bracket, which stays visible.
          ranges.push({
            from: (starts[index] ?? 0) + line.length,
            to: (starts[next] ?? 0) + indent,
            count,
          });
          return;
        }
        if (indentOf(current) === indent + 2 && current.trim().startsWith("{")) count += 1;
        continue;
      }
      const inside =
        current.trim() === "" ||
        indentOf(current) > indent ||
        (indentOf(current) === indent && current.trimStart().startsWith("- "));
      if (!inside) break;
      if (current.trim() !== "") last = next;
      const item = current.trimStart().startsWith("- ") || current.trim() === "-";
      if (item && indentOf(current) <= indent + 2) count += 1;
    }
    if (yaml && last > index) {
      ranges.push({
        from: (starts[index] ?? 0) + line.length,
        to: (starts[last] ?? 0) + (lines[last] ?? "").length,
        count,
      });
    }
  });
  return ranges;
}
