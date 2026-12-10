import { FIXED, GENERATOR_BY_KEY, ONE_OF } from "./generators";
import {
  BASE_PATH,
  FIELD_NAME,
  MAX_DEPTH,
  newField,
  type FieldType,
  type ResourceField,
} from "./resource-fields";

/**
 * The object template: a record as it will look, where "$generator(args)" calls a Faker.js
 * function, "key?" makes a field optional and anything else is a fixed value.
 *
 *   {
 *     "id": "$uuid",
 *     "price": "$commerce.price(5, 60, 2)",
 *     "status": "$oneOf(draft, published)",
 *     "trainerId": "$ref(/trainers)",
 *     "nickname?": "$internet.username|unique",
 *     "tags": ["$word.noun", 1, 3],
 *     "publisher": { "name": "$company.name" },
 *     "formats": ["tapa dura", "ebook"]
 *   }
 */

export type Arg = ResourceField["args"][number];

/** How a field with no generator writes its type. */
const TYPE_TOKENS: Partial<Record<FieldType, string>> = {
  STRING: "string",
  INTEGER: "integer",
  NUMBER: "number",
  BOOLEAN: "boolean",
  DATE: "date",
  UUID: "uuid",
};
const TOKEN_TYPES = new Map(
  // The keys of TYPE_TOKENS are field types by its own type.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  Object.entries(TYPE_TOKENS).map(([type, token]) => [token, type as FieldType]),
);

const NUMBER = /^-?\d+(?:\.\d+)?$/;
const UNIQUE = "|unique";

function parseArg(raw: string): Arg {
  const text = raw.trim();
  if (text === "") return null;
  const quote = text[0];
  if ((quote === "'" || quote === '"') && text.endsWith(quote) && text.length >= 2) {
    return text.slice(1, -1).replaceAll(/\\(.)/g, "$1");
  }
  if (NUMBER.test(text)) return Number(text);
  if (text === "true" || text === "false") return text === "true";
  if (text === "null") return null;
  return text;
}

/** The arguments inside the parentheses, split on commas outside quotes. */
export function parseArgs(inner: string): Arg[] {
  const parts: string[] = [];
  let current = "";
  let quote: string | null = null;
  for (let index = 0; index < inner.length; index++) {
    const char = inner[index] ?? "";
    if (quote) {
      current += char;
      if (char === "\\") current += inner[++index] ?? "";
      else if (char === quote) quote = null;
    } else if (char === "'" || char === '"') {
      quote = char;
      current += char;
    } else if (char === ",") {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.map(parseArg);
}

const formatArg = (arg: Arg) => {
  if (arg === null) return "";
  if (typeof arg !== "string") return String(arg);
  const bare = /^[^\s,'"()\\][^,'"()\\]*$/.test(arg) && !/\s$/.test(arg) && parseArg(arg) === arg;
  return bare ? arg : `'${arg.replaceAll(/['\\]/g, "\\$&")}'`;
};

/** "(5, 60)" for the arguments given; trailing defaults are left out. */
export function formatArgs(args: readonly Arg[]) {
  const given = [...args];
  while (given.length > 0 && given.at(-1) === null) given.pop();
  return given.length > 0 ? `(${given.map(formatArg).join(", ")})` : "";
}

/** "$commerce.price(5, 60)": how a field that is not an object, a list or fixed is written. */
export function expressionOf(field: ResourceField) {
  const call = field.references
    ? `ref(${field.references})`
    : field.generator
      ? `${field.generator}${formatArgs(field.args)}`
      : (TYPE_TOKENS[field.type] ?? "string");
  return `$${call}${field.unique ? UNIQUE : ""}`;
}

/** Fixed strings that start with "$" are written "$$…" so they are not read as generators. */
const escapeFixed = (value: unknown): unknown =>
  typeof value === "string"
    ? value.startsWith("$")
      ? `$${value}`
      : value
    : Array.isArray(value)
      ? value.map(escapeFixed)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, escapeFixed(item)]))
        : value;

const unescapeFixed = (value: unknown): unknown =>
  typeof value === "string"
    ? value.startsWith("$$")
      ? value.slice(1)
      : value
    : Array.isArray(value)
      ? value.map(unescapeFixed)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, unescapeFixed(item)]))
        : value;

function templateValue(field: ResourceField): unknown {
  if (field.generator === FIXED) return escapeFixed(field.value ?? null);
  if (field.type === "OBJECT" && !field.generator) return templateObject(field.fields ?? []);
  if (field.type === "ARRAY" && !field.generator) {
    const item = templateValue(field.items ?? newField());
    const [min = null, max = null] = field.args;
    if (typeof min !== "number" && typeof max !== "number") return [item];
    if (min === max || typeof max !== "number") return [item, min];
    return [item, typeof min === "number" ? min : 0, max];
  }
  return expressionOf(field);
}

const templateObject = (fields: ResourceField[]) =>
  Object.fromEntries(
    fields.map((field) => [field.required ? field.name : `${field.name}?`, templateValue(field)]),
  );

/** The fields written as an object template. */
export const toTemplate = (fields: ResourceField[]) =>
  // Lists of plain values stay on one line: ["$word.noun", 1, 3].
  JSON.stringify(templateObject(fields), null, 2).replaceAll(
    /\[\n\s*([^[\]{}]*?)\n\s*\]/g,
    (_, items: string) => `[${items.split(/,\n\s*/).join(", ")}]`,
  );

export type TemplateErrorCode =
  | "syntax"
  | "root"
  | "expression"
  | "unknown"
  | "args"
  | "argType"
  | "oneOf"
  | "ref"
  | "name"
  | "repeated"
  | "idMissing"
  | "idType"
  | "empty"
  | "depth"
  /** A stream source's state template; the detail names the problem. */
  | "state";

export interface TemplateIssue {
  code: TemplateErrorCode;
  /** The keys from the root to the value, as written ("[]" is a list's item). */
  path: string[];
  /** What is wrong, such as the unknown generator's name. */
  detail?: string;
}

export type TemplateResult =
  { ok: true; fields: ResourceField[] } | { ok: false; issues: TemplateIssue[] };

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

const isExpression = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("$") && !value.startsWith("$$");

function fixedType(value: unknown): FieldType {
  if (typeof value === "boolean") return "BOOLEAN";
  if (typeof value === "number") return Number.isInteger(value) ? "INTEGER" : "NUMBER";
  if (Array.isArray(value)) return "ARRAY";
  if (isObject(value)) return "OBJECT";
  return "STRING";
}

const EXPRESSION = /^\$([A-Za-z][\w.]*)(?:\((.*)\))?(\|unique)?$/s;

class Reader {
  readonly issues: TemplateIssue[] = [];

  private readonly previous: Map<string, ResourceField>;

  constructor(previous: Map<string, ResourceField>) {
    this.previous = previous;
  }

  object(value: Record<string, unknown>, path: string[], depth: number): ResourceField[] {
    if (depth > MAX_DEPTH) {
      this.issues.push({ code: "depth", path, detail: String(MAX_DEPTH) });
      return [];
    }
    const seen = new Set<string>();
    return Object.entries(value).map(([key, item]) => {
      const optional = key.endsWith("?");
      const name = optional ? key.slice(0, -1) : key;
      const at = [...path, key];
      if (!FIELD_NAME.test(name)) this.issues.push({ code: "name", path: at, detail: name });
      else if (seen.has(name)) this.issues.push({ code: "repeated", path: at, detail: name });
      seen.add(name);
      const field = this.value(item, at, depth);
      field.name = name;
      field.required = !optional;
      return field;
    });
  }

  /** A field from a value written at a level (1 for the record's own fields). */
  value(value: unknown, path: string[], depth: number): ResourceField {
    if (isObject(value)) {
      return newField({ type: "OBJECT", fields: this.object(value, path, depth + 1) });
    }
    if (
      Array.isArray(value) &&
      value.length >= 1 &&
      value.length <= 3 &&
      (isObject(value[0]) || isExpression(value[0])) &&
      value.slice(1).every(isCount)
    ) {
      const [item, rawMin, rawMax] = value;
      const min = typeof rawMin === "number" ? rawMin : undefined;
      const max = typeof rawMax === "number" ? rawMax : undefined;
      return newField({
        type: "ARRAY",
        args: min === undefined ? [] : [min, max ?? min],
        items: { ...this.value(item, [...path, "[]"], depth), name: "" },
      });
    }
    if (isExpression(value)) return this.expression(value, path);
    const fixed = unescapeFixed(value);
    return newField({ type: fixedType(fixed), generator: FIXED, value: fixed });
  }

  expression(text: string, path: string[]): ResourceField {
    const match = EXPRESSION.exec(text.trim());
    if (!match) {
      this.issues.push({ code: "expression", path, detail: text });
      return newField();
    }
    const [, call = "", inner, unique] = match;
    const args = inner === undefined ? [] : parseArgs(inner);
    const field = newField({ unique: Boolean(unique) });

    const type = TOKEN_TYPES.get(call);
    if (type) return { ...field, type };

    if (call === "ref") {
      const target = args[0];
      if (args.length !== 1 || typeof target !== "string" || !BASE_PATH.test(target)) {
        this.issues.push({ code: "ref", path });
        return field;
      }
      // The type of the ids it holds is kept from before; a new relation starts as integers.
      const before = this.previous.get(path.join("."));
      return {
        ...field,
        type: before?.references ? before.type : "INTEGER",
        references: target,
      };
    }

    if (call === ONE_OF) {
      const options = args.filter((option) => option !== null);
      if (options.length === 0) {
        this.issues.push({ code: "oneOf", path });
        return field;
      }
      const numbers = options.every((option) => typeof option === "number");
      return {
        ...field,
        type: numbers
          ? options.every((option) => Number.isInteger(option))
            ? "INTEGER"
            : "NUMBER"
          : "STRING",
        generator: ONE_OF,
        args: numbers ? options : options.map(String),
      };
    }

    const generator = GENERATOR_BY_KEY.get(call);
    if (!generator) {
      this.issues.push({ code: "unknown", path, detail: call });
      return field;
    }
    if (args.length > generator.params.length) {
      this.issues.push({
        code: "args",
        path,
        detail: generator.params.map((param) => param.name).join(", ") || "-",
      });
    }
    const typed = generator.params.map((param, index) => {
      const arg = args[index] ?? null;
      if (arg === null) return null;
      if (param.kind === "number" && typeof arg !== "number") {
        this.issues.push({ code: "argType", path, detail: param.name });
      }
      return param.kind === "text" ? String(arg) : arg;
    });
    while (typed.length > 0 && typed.at(-1) === null) typed.pop();
    return { ...field, type: generator.type, generator: call, args: typed };
  }
}

/** Index of fields by their path ("publisher.name"), to keep what the template cannot say. */
function indexFields(fields: ResourceField[], prefix: string[] = []) {
  const index = new Map<string, ResourceField>();
  for (const field of fields) {
    const path = [...prefix, field.required ? field.name : `${field.name}?`];
    index.set(path.join("."), field);
    for (const [key, value] of indexFields(field.fields ?? [], path)) index.set(key, value);
  }
  return index;
}

/** The id field must be there, required, and a plain UUID or integer. */
function checkId(
  reader: Reader,
  fields: ResourceField[],
  parsed: Record<string, unknown>,
  idField: string,
) {
  const id = fields.find((field) => field.name === idField);
  if (!id) {
    reader.issues.push({ code: "idMissing", path: [], detail: idField });
  } else if (
    !id.required ||
    id.generator !== null ||
    id.references ||
    (id.type !== "UUID" && id.type !== "INTEGER")
  ) {
    const key = Object.keys(parsed).find((candidate) => candidate.replace(/\?$/, "") === idField);
    reader.issues.push({ code: "idType", path: [key ?? idField], detail: idField });
  }
}

/** Fields from an object template, or what is wrong with it. */
export function fromTemplate(
  text: string,
  { idField, previous = [] }: { idField: string | null; previous?: ResourceField[] },
): TemplateResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      issues: [{ code: "syntax", path: [], detail: error instanceof Error ? error.message : "" }],
    };
  }
  if (!isObject(parsed)) return { ok: false, issues: [{ code: "root", path: [] }] };
  const reader = new Reader(indexFields(previous));
  const fields = reader.object(parsed, [], 1);
  if (fields.length === 0) reader.issues.push({ code: "empty", path: [] });

  if (idField !== null) checkId(reader, fields, parsed, idField);
  return reader.issues.length > 0 ? { ok: false, issues: reader.issues } : { ok: true, fields };
}

/** Where in the text a path is written, following its keys in order; 0 when not found. */
export function locate(text: string, path: string[]) {
  let at = 0;
  for (const key of path) {
    if (key === "[]") continue;
    const found = text.indexOf(JSON.stringify(key), at);
    if (found === -1) return at;
    at = found;
  }
  return at;
}
