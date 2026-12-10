import { FIXED, ONE_OF } from "@/features/resources/generators";
import {
  generatorFor,
  newField,
  type FieldType,
  type ResourceField,
} from "@/features/resources/resource-fields";
import { NO_CHAOS } from "@/features/streams/stream-chaos";
import { DEFAULT_EMITTER } from "@/features/streams/stream-emitter";
import { defaultRhythm } from "@/features/streams/stream-rhythm";
import type { Schemas } from "@/lib/api/client";

import { DOCUMENT_VERSION, type PortableDocument, type PortableItem } from "./document";

/*
 * AsyncAPI, the standard that describes event APIs as OpenAPI describes HTTP ones: a project's
 * streams become channels whose messages carry a JSON Schema made from the stream's fields, and
 * an AsyncAPI document (2.x or 3.x) becomes streams whose fields come from those schemas.
 */

type JsonSchema = Record<string, unknown>;

/** What a stream needs to be described as a channel. */
export interface AsyncStream {
  name: string;
  path: string;
  channel: Schemas["StreamChannel"];
  fields: ResourceField[];
  sample: Record<string, unknown>;
  eventsPerMinute: number;
}

/** Where the project's streams are served, as AsyncAPI servers say it. */
export interface AsyncServer {
  /** "localhost:5173" */
  host: string;
  /** "/m/n2o9uur3" */
  pathname: string;
  secure: boolean;
}

/** A resolved part of the document as an object to read, or an empty one when it is not. */
const asSchema = (value: unknown): JsonSchema => (isRecord(value) ? value : {});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** A channel's key: the path without slashes, such as "humedad" or "pedidos-tienda". */
const channelKey = (path: string) =>
  path.replaceAll(/^\/+|\/+$/g, "").replaceAll(/[^A-Za-z0-9]+/g, "-") || "root";

const camel = (key: string) =>
  key.replaceAll(/-(\w)/g, (_, letter: string) => letter.toUpperCase());

/** A field as JSON Schema: its type, and the values it can take when they are known. */
export function schemaOfField(field: ResourceField): JsonSchema {
  if (field.generator === FIXED) return { const: field.value ?? null };
  if (field.generator === ONE_OF && field.args.length > 0) {
    return { type: field.type === "STRING" ? "string" : "number", enum: field.args };
  }
  switch (field.type) {
    case "INTEGER":
      return { type: "integer" };
    case "NUMBER":
      return { type: "number" };
    case "BOOLEAN":
      return { type: "boolean" };
    case "DATE":
      return { type: "string", format: "date-time" };
    case "UUID":
      return { type: "string", format: "uuid" };
    case "OBJECT":
      return objectSchema(field.fields ?? []);
    case "ARRAY": {
      const [min, max] = field.args;
      return {
        type: "array",
        items: field.items ? schemaOfField(field.items) : {},
        ...(typeof min === "number" ? { minItems: min } : {}),
        ...(typeof max === "number" ? { maxItems: max } : {}),
      };
    }
    default:
      return { type: "string" };
  }
}

/** Fields as the schema of an object, with the required ones listed. */
export function objectSchema(fields: ResourceField[]): JsonSchema {
  const required = fields.filter((field) => field.required).map((field) => field.name);
  return {
    type: "object",
    properties: Object.fromEntries(fields.map((field) => [field.name, schemaOfField(field)])),
    ...(required.length > 0 ? { required } : {}),
  };
}

/** The schema of an example value, for streams whose fields are not their own (a resource's). */
function schemaOfValue(value: unknown): JsonSchema {
  if (typeof value === "boolean") return { type: "boolean" };
  if (typeof value === "number") return { type: Number.isInteger(value) ? "integer" : "number" };
  if (Array.isArray(value))
    return { type: "array", items: value.length ? schemaOfValue(value[0]) : {} };
  if (isRecord(value)) {
    return {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(value).map(([key, v]) => [key, schemaOfValue(v)]),
      ),
    };
  }
  return { type: "string" };
}

/** An AsyncAPI 3.0 document of the given streams, served from the project's mock URL. */
export function toAsyncApi(
  project: { name: string; description: string | null },
  server: AsyncServer,
  streams: AsyncStream[],
): JsonSchema {
  const protocols = new Set(streams.map((stream) => stream.channel));
  const servers: JsonSchema = {};
  if (protocols.has("SSE")) {
    servers.sse = {
      host: server.host,
      pathname: server.pathname,
      protocol: server.secure ? "https" : "http",
      description: "Server-Sent Events",
    };
  }
  if (protocols.has("WEBSOCKET")) {
    servers.websocket = {
      host: server.host,
      pathname: server.pathname,
      protocol: server.secure ? "wss" : "ws",
      description: "WebSocket",
    };
  }
  const channels: JsonSchema = {};
  const operations: JsonSchema = {};
  for (const stream of streams) {
    const key = channelKey(stream.path);
    const serverKey = stream.channel === "SSE" ? "sse" : "websocket";
    channels[key] = {
      address: stream.path,
      title: stream.name,
      servers: [{ $ref: `#/servers/${serverKey}` }],
      messages: {
        event: {
          name: "event",
          contentType: "application/json",
          payload:
            stream.fields.length > 0 ? objectSchema(stream.fields) : schemaOfValue(stream.sample),
          examples: [{ payload: stream.sample }],
        },
      },
      "x-mockupapi-events-per-minute": stream.eventsPerMinute,
    };
    operations[camel(`receive-${key}`)] = {
      action: "receive",
      channel: { $ref: `#/channels/${key}` },
      messages: [{ $ref: `#/channels/${key}/messages/event` }],
    };
  }
  return {
    asyncapi: "3.0.0",
    info: {
      title: project.name,
      version: "1.0.0",
      ...(project.description ? { description: project.description } : {}),
    },
    defaultContentType: "application/json",
    servers,
    channels,
    operations,
  };
}

/** Whether a parsed document is an AsyncAPI one, of any version. */
export const isAsyncApi = (value: unknown): value is JsonSchema =>
  isRecord(value) && typeof value.asyncapi === "string";

/** Follows a local "$ref" such as "#/components/schemas/Order"; anything else stays as it is. */
function resolver(document: JsonSchema) {
  const resolve = (value: unknown, depth = 0): unknown => {
    if (!isRecord(value) || typeof value.$ref !== "string" || depth > 20) return value;
    if (!value.$ref.startsWith("#/")) return {};
    let target: unknown = document;
    for (const part of value.$ref.slice(2).split("/")) {
      const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
      target = isRecord(target) ? target[key] : undefined;
    }
    return resolve(target, depth + 1);
  };
  return resolve;
}

/** A field from a JSON Schema property: its type, the values it can take, nested fields. */
function fieldOf(
  name: string,
  raw: unknown,
  required: boolean,
  resolve: (value: unknown) => unknown,
): ResourceField {
  const schema = asSchema(resolve(raw));
  if ("const" in schema) {
    const value = schema.const;
    return newField({ name, type: typeOfValue(value), generator: FIXED, value, required });
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    const values = schema.enum.filter(
      (value): value is string | number => typeof value === "string" || typeof value === "number",
    );
    const type: FieldType = values.every((value) => typeof value === "number")
      ? values.every(Number.isInteger)
        ? "INTEGER"
        : "NUMBER"
      : "STRING";
    return newField({ name, type, generator: ONE_OF, args: values, required });
  }
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== "null") : schema.type;
  switch (type) {
    case "integer":
      return newField({
        name,
        type: "INTEGER",
        generator: generatorFor(name, "INTEGER"),
        required,
      });
    case "number":
      return newField({ name, type: "NUMBER", generator: generatorFor(name, "NUMBER"), required });
    case "boolean":
      return newField({ name, type: "BOOLEAN", required });
    case "object": {
      const properties = isRecord(schema.properties) ? schema.properties : {};
      const needed = new Set(Array.isArray(schema.required) ? schema.required : []);
      return newField({
        name,
        type: "OBJECT",
        required,
        fields: Object.entries(properties).map(([key, value]) =>
          fieldOf(key, value, needed.has(key), resolve),
        ),
      });
    }
    case "array": {
      const min = typeof schema.minItems === "number" ? schema.minItems : 1;
      const max = typeof schema.maxItems === "number" ? schema.maxItems : Math.max(min, 3);
      return newField({
        name,
        type: "ARRAY",
        args: [min, max],
        required,
        items: fieldOf("", schema.items ?? {}, true, resolve),
      });
    }
    default: {
      if (schema.format === "uuid") return newField({ name, type: "UUID", required });
      if (schema.format === "date-time" || schema.format === "date") {
        return newField({ name, type: "DATE", required });
      }
      return newField({ name, generator: generatorFor(name, "STRING"), required });
    }
  }
}

function typeOfValue(value: unknown): FieldType {
  if (typeof value === "boolean") return "BOOLEAN";
  if (typeof value === "number") return Number.isInteger(value) ? "INTEGER" : "NUMBER";
  return "STRING";
}

interface FoundChannel {
  key: string;
  address: string;
  title: string | null;
  payload: unknown;
  example: unknown;
  protocol: string | null;
  eventsPerMinute: number | null;
}

/** The channels of a 3.x document, with the payload of their first message. */
function channels3(document: JsonSchema, resolve: (value: unknown) => unknown): FoundChannel[] {
  const servers = isRecord(document.servers) ? document.servers : {};
  const channels = isRecord(document.channels) ? document.channels : {};
  return Object.entries(channels).map(([key, raw]) => {
    const channel = asSchema(resolve(raw));
    const messages = isRecord(channel.messages) ? Object.values(channel.messages) : [];
    const message = asSchema(resolve(messages[0]));
    const examples = Array.isArray(message.examples) ? message.examples : [];
    const firstServer = Array.isArray(channel.servers)
      ? asSchema(resolve(channel.servers[0]))
      : asSchema(Object.values(servers)[0]);
    return {
      key,
      address: typeof channel.address === "string" ? channel.address : `/${key}`,
      title: typeof channel.title === "string" ? channel.title : null,
      payload: message.payload,
      example: isRecord(examples[0]) ? examples[0].payload : undefined,
      protocol: typeof firstServer?.protocol === "string" ? firstServer.protocol : null,
      eventsPerMinute:
        typeof channel["x-mockupapi-events-per-minute"] === "number"
          ? channel["x-mockupapi-events-per-minute"]
          : null,
    };
  });
}

/** The channels of a 2.x document: the key is the address, the message hangs from an operation. */
function channels2(document: JsonSchema, resolve: (value: unknown) => unknown): FoundChannel[] {
  const servers = isRecord(document.servers) ? Object.values(document.servers) : [];
  const protocol =
    isRecord(servers[0]) && typeof servers[0].protocol === "string" ? servers[0].protocol : null;
  const channels = isRecord(document.channels) ? document.channels : {};
  return Object.entries(channels).map(([address, raw]) => {
    const channel = asSchema(resolve(raw));
    const operation = asSchema(resolve(channel.subscribe ?? channel.publish));
    let message = asSchema(resolve(operation.message));
    if (Array.isArray(message.oneOf)) message = asSchema(resolve(message.oneOf[0]));
    const examples = Array.isArray(message.examples) ? message.examples : [];
    return {
      key: channelKey(address),
      address: address.startsWith("/") ? address : `/${address}`,
      title: typeof operation.summary === "string" ? operation.summary : null,
      payload: message.payload,
      example: isRecord(examples[0]) ? examples[0].payload : undefined,
      protocol,
      eventsPerMinute: null,
    };
  });
}

/** A path a stream can answer at: no parameters, only safe characters. */
function streamPath(address: string) {
  const cleaned = address
    .replaceAll(/\{[^}]*\}/g, "")
    .replaceAll(/[^A-Za-z0-9/_-]+/g, "-")
    .replaceAll(/\/{2,}/g, "/")
    .replaceAll(/^[/-]+|[/-]+$/g, "");
  return cleaned ? `/${cleaned}` : "/eventos";
}

/**
 * The streams an AsyncAPI document describes, as a MockupAPI document: one stream per channel,
 * with fields from its message's schema, ready for the usual import review.
 */
export function fromAsyncApi(document: JsonSchema): PortableDocument {
  const resolve = resolver(document);
  const version = String(document.asyncapi);
  const found = version.startsWith("2.")
    ? channels2(document, resolve)
    : channels3(document, resolve);
  const info = isRecord(document.info) ? document.info : {};
  const items: PortableItem[] = found.map((channel) => {
    const schema = asSchema(resolve(channel.payload));
    const root = fieldOf("", schema, true, resolve);
    const fields =
      root.type === "OBJECT" && root.fields && root.fields.length > 0
        ? root.fields
        : [newField({ name: "value", type: root.type === "OBJECT" ? "STRING" : root.type })];
    const eventsPerMinute = channel.eventsPerMinute ?? 60;
    return {
      kind: "stream",
      spec: {
        name: channel.title ?? channel.key,
        icon: null,
        path: streamPath(channel.address),
        channel: channel.protocol && /^wss?$/i.test(channel.protocol) ? "WEBSOCKET" : "SSE",
        status: "RUNNING",
        source: "FIELDS",
        resourcePath: null,
        resourceMode: null,
        replay: null,
        entityCount: 1,
        eventsPerMinute,
        emitter: DEFAULT_EMITTER,
        fields,
        fieldStates: {},
        notices: [],
        typeField: "type",
        eventName: "update",
        chartField:
          fields.find((field) => field.type === "NUMBER" || field.type === "INTEGER")?.name ?? null,
        unit: null,
        rhythm: defaultRhythm(eventsPerMinute),
        chaos: NO_CHAOS,
        seed: null,
        destinations: [],
      },
    };
  });
  return {
    mockupapi: DOCUMENT_VERSION,
    kind: "project",
    spec: {
      name: typeof info.title === "string" ? info.title : "AsyncAPI",
      ...(typeof info.description === "string" ? { description: info.description } : {}),
      settings: null,
    },
    items,
  };
}
