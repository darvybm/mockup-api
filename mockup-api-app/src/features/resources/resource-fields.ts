import type { Schemas } from "@/lib/api/client";

import { GENERATOR_BY_KEY } from "./generators";

export type ResourceField = Schemas["ResourceFieldDto"];
export type FieldType = ResourceField["type"];
export type ResourceRecord = Record<string, unknown>;
export type ResourceOperation = Schemas["ResourceOperation"];

/** The routes a resource can answer, in the order they are listed, with their method and path. */
export const OPERATIONS: ReadonlyArray<{
  operation: ResourceOperation;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  item: boolean;
}> = [
  { operation: "LIST", method: "GET", item: false },
  { operation: "GET", method: "GET", item: true },
  { operation: "CREATE", method: "POST", item: false },
  { operation: "REPLACE", method: "PUT", item: true },
  { operation: "UPDATE", method: "PATCH", item: true },
  { operation: "DELETE", method: "DELETE", item: true },
];

export const ALL_OPERATIONS = OPERATIONS.map(({ operation }) => operation);

/** The methods a resource answers to, once each, for compact lists. */
export const methodsOf = (operations: readonly ResourceOperation[]) => [
  ...new Set(
    OPERATIONS.filter(({ operation }) => operations.includes(operation)).map(
      ({ method }) => method,
    ),
  ),
];

export const FIELD_TYPES: readonly FieldType[] = [
  "STRING",
  "INTEGER",
  "NUMBER",
  "BOOLEAN",
  "DATE",
  "UUID",
  "OBJECT",
  "ARRAY",
];

/** A field name: a letter or underscore, then letters, digits or underscores. */
export const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A field with the defaults for everything not given. */
export const newField = (patch: Partial<ResourceField> = {}): ResourceField => ({
  name: "",
  type: "STRING",
  generator: null,
  args: [],
  required: true,
  unique: false,
  references: null,
  ...patch,
});

/** Why a field cannot be saved, if it cannot: empty, not a valid name or repeated. */
export function fieldError(fields: ResourceField[], index: number) {
  const name = fields[index]?.name.trim() ?? "";
  if (!name) return "required";
  if (!FIELD_NAME.test(name)) return "invalid";
  if (fields.findIndex((field) => field.name.trim() === name) !== index) return "repeated";
  return null;
}

/** The fields nested in a field: an object's, or those of the objects a list holds. */
export const childrenOf = (field: ResourceField) =>
  field.type === "OBJECT" ? field.fields : field.type === "ARRAY" ? field.items?.fields : undefined;

/**
 * Most levels of fields: a record's own, an object's inside it, and one more. Deeper data is
 * usually another resource, related by id.
 */
export const MAX_DEPTH = 3;

/** How many levels of fields there are: 1 when none of them holds fields. */
export const depthOf = (fields: ResourceField[]): number =>
  1 +
  Math.max(
    0,
    ...fields.map((field) => {
      const children = childrenOf(field);
      return children ? depthOf(children) : 0;
    }),
  );

/** Whether any field, at any depth, cannot be saved. */
export const hasFieldErrors = (fields: ResourceField[]): boolean =>
  fields.some((field, index) => {
    const children = childrenOf(field);
    return fieldError(fields, index) !== null || (children ? hasFieldErrors(children) : false);
  });

/** The fields with their names trimmed, at any depth. */
export const trimFields = (fields: ResourceField[]): ResourceField[] =>
  fields.map((field) => ({
    ...field,
    name: field.name.trim(),
    ...(field.fields && { fields: trimFields(field.fields) }),
    ...(field.items && { items: trimFields([field.items])[0] }),
  }));

/** Most records a pasted example may bring; the rest is generated. */
export const MAX_SAMPLE_RECORDS = 200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/** Fake data for well known field names, so generated records look real. */
const GENERATOR_BY_NAME: Array<[RegExp, string]> = [
  [/^e?-?mail$|email/i, "internet.email"],
  [/phone|telefono|tel$/i, "phone.number"],
  [/^first_?name$|^nombre$/i, "person.firstName"],
  [/^last_?name$|^apellido$/i, "person.lastName"],
  [/^(full_?)?name$/i, "person.fullName"],
  [/user_?name/i, "internet.username"],
  [/avatar|image|photo|picture|imagen|foto/i, "image.url"],
  [/url|website|link/i, "internet.url"],
  [/city|ciudad/i, "location.city"],
  [/country|pais/i, "location.country"],
  [/address|direccion/i, "location.streetAddress"],
  [/title|titulo/i, "lorem.sentence"],
  [/description|descripcion|bio|body|content/i, "lorem.paragraph"],
  [/price|precio|amount|monto|total/i, "commerce.price"],
  [/company|empresa/i, "company.name"],
  [/color/i, "color.human"],
  [/birth|nacimiento/i, "date.birthdate"],
  [/(created|updated|deleted)_?at$|^fecha/i, "date.recent"],
  [/^(age|edad|count|quantity|cantidad|stock)$/i, "number.int"],
];

/** A fake data generator that suits a field by its name and type, if one does. */
export const generatorFor = (name: string, type: FieldType) =>
  GENERATOR_BY_NAME.find(
    ([pattern, key]) => pattern.test(name) && GENERATOR_BY_KEY.get(key)?.type === type,
  )?.[1] ?? null;

function typeOf(value: unknown): FieldType {
  if (typeof value === "boolean") return "BOOLEAN";
  if (typeof value === "number") return Number.isInteger(value) ? "INTEGER" : "NUMBER";
  if (Array.isArray(value)) return "ARRAY";
  if (value !== null && typeof value === "object") return "OBJECT";
  if (typeof value === "string") {
    if (UUID.test(value)) return "UUID";
    if (ISO_DATE.test(value) && !Number.isNaN(Date.parse(value))) return "DATE";
  }
  return "STRING";
}

const isRecord = (value: unknown): value is ResourceRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const present = (value: unknown) => value !== null && value !== undefined;

/**
 * Fields that describe a set of objects: one per key, required when every object has it, typed
 * from the first value that is not null. Nested objects and lists become nested fields.
 */
function fieldsOf(objects: ResourceRecord[]): ResourceField[] {
  const names = [...new Set(objects.flatMap((object) => Object.keys(object)))];
  return names.map((name) => {
    const values = objects.map((object) => object[name]);
    const field = describe(name, values.filter(present));
    field.required = values.every(present);
    return field;
  });
}

/** A field for the values a key takes. */
function describe(name: string, values: unknown[]): ResourceField {
  const type = typeOf(values[0]);
  if (type === "OBJECT") return newField({ name, type, fields: fieldsOf(values.filter(isRecord)) });
  if (type === "ARRAY") {
    const lists = values.filter(Array.isArray);
    const lengths = lists.map((list) => list.length);
    const elements = lists.flat().filter(present);
    return newField({
      name,
      type,
      args: [Math.min(...lengths), Math.max(...lengths)],
      items: elements.length > 0 ? describe("", elements) : newField(),
    });
  }
  return newField({ name, type, generator: generatorFor(name, type) });
}

export type Inference =
  | { ok: true; fields: ResourceField[]; records: ResourceRecord[] }
  | { ok: false; error: "invalid" | "shape" | "empty" };

/** Fields and records from a pasted example: one object or a list of them. */
export function inferFromJson(text: string): Inference {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "invalid" };
  }
  const list = Array.isArray(parsed) ? parsed : [parsed];
  if (!list.every(isRecord)) return { ok: false, error: "shape" };
  const records = list.slice(0, MAX_SAMPLE_RECORDS);
  const fields = fieldsOf(records);
  if (fields.length === 0) return { ok: false, error: "empty" };
  return { ok: true, fields, records };
}

/** The base path suggested for a name: "Entrenadores Pokémon" becomes "/entrenadores-pokemon". */
export const suggestPath = (name: string) =>
  `/${name
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")}`;

/** A base path is one or more plain segments, without parameters: "/pokemon", "/v1/items". */
export const BASE_PATH = /^(?:\/[A-Za-z0-9._~-]+)+$/;

/** Fields a new blank resource starts with. */
export const BLANK_FIELDS: ResourceField[] = [
  newField({ name: "id", type: "UUID" }),
  newField({ name: "name", generator: "person.fullName" }),
  newField({ name: "createdAt", type: "DATE", generator: "date.recent" }),
];
