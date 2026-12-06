export type FieldType =
  | "string"
  | "integer"
  | "decimal"
  | "boolean"
  | "date"
  | "email"
  | "uuid"
  | "url"
  | "array"
  | "object"
  | "null";

export interface InferredField {
  name: string;
  type: FieldType;
  /** The resource this field points to, when it looks like a foreign key (`authorId`). */
  references?: string;
}

export type InferResult =
  | { ok: true; record: Record<string, unknown>; fields: InferredField[] }
  | { ok: false; error: "syntax" | "shape" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const URL_LIKE = /^https?:\/\/\S+$/;
const FOREIGN_KEY = /^(.+?)(?:Id|_id)$/;

/** English plural good enough for resource names: category -> categories, author -> authors. */
export function pluralize(word: string): string {
  if (/[^aeiou]y$/.test(word)) {
    return `${word.slice(0, -1)}ies`;
  }
  if (/(?:s|x|z|ch|sh)$/.test(word)) {
    return `${word}es`;
  }
  return `${word}s`;
}

function typeOf(value: unknown): FieldType {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  switch (typeof value) {
    case "number":
      return Number.isInteger(value) ? "integer" : "decimal";
    case "boolean":
      return "boolean";
    case "string":
      if (UUID.test(value)) return "uuid";
      if (EMAIL.test(value)) return "email";
      if (URL_LIKE.test(value)) return "url";
      if (ISO_DATE.test(value) && !Number.isNaN(Date.parse(value))) return "date";
      return "string";
    default:
      return "object";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a JSON response body (one object, or a list of them) and infers the resource's fields.
 * `id` is left out of the fields: MockupAPI assigns it.
 */
export function inferSchema(text: string): InferResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "syntax" };
  }

  const record: unknown = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!isRecord(record) || Object.keys(record).length === 0) {
    return { ok: false, error: "shape" };
  }

  const fields = Object.entries(record)
    .filter(([name]) => name !== "id")
    .map(([name, value]): InferredField => {
      const type = typeOf(value);
      const key = FOREIGN_KEY.exec(name)?.[1];
      return key && (type === "integer" || type === "string" || type === "uuid")
        ? { name, type, references: pluralize(key) }
        : { name, type };
    });

  return { ok: true, record, fields };
}

/** A short, stable id for a body, so the same JSON always gets the same mock URL. */
export function publicIdFor(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return (hash >>> 0).toString(36).padStart(6, "0").slice(-6);
}
