import { bodyValue, checkRule } from "@/features/endpoints/editor/evaluate";
import { operatorNeedsValue } from "@/features/endpoints/editor/endpoint-form";
import { VARIABLE, withoutVariables } from "@/features/endpoints/editor/template-variables";
import type { Schemas } from "@/lib/api/client";

import { bodyOf, type WebhookEvent } from "./webhook-payload";

type Content = Schemas["WebhookContent"];
type Envelope = Schemas["WebhookEnvelope"];
export type WebhookVariant = Schemas["WebhookVariant"];
export type WebhookRule = Schemas["WebhookRule"];

/** The envelopes picked without code; CUSTOM is the template written by hand. */
export const VISUAL_ENVELOPES = ["MOCKUPAPI", "STRIPE", "NONE"] as const satisfies Envelope[];

/** Same limits as the endpoints' rules, so both engines read alike. */
export const CONTENT_LIMITS = { variants: 20, rules: 20, headers: 50, body: 60_000 } as const;

/** JSON path subset the rules accept: $.amount, $.customer.email, $.items[0].id. */
const JSON_PATH = /^\$(\.[A-Za-z_][A-Za-z0-9_-]*|\[\d+\])*$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether a rule holds for the data of an event. */
export function ruleHolds(rule: WebhookRule, data: unknown): boolean {
  return checkRule(
    { source: "BODY", key: rule.key, operator: rule.operator, value: rule.value ?? "" },
    { params: {}, query: [], headers: [], body: "" },
    data,
  ).matched;
}

/** Whether a variant's rules hold (all or any); one without rules never does. */
export function variantMatches(variant: WebhookVariant, data: unknown): boolean {
  if (variant.rules.length === 0) return false;
  return variant.matchMode === "ALL"
    ? variant.rules.every((rule) => ruleHolds(rule, data))
    : variant.rules.some((rule) => ruleHolds(rule, data));
}

/** The variant an event sends, in order, the first that matches; null for the webhook's own. */
export const variantFor = (content: Content, data: unknown): WebhookVariant | null =>
  content.variants.find((variant) => variantMatches(variant, data)) ?? null;

/** The value a template variable stands for, or undefined when there is none. */
function variableValue(name: string, event: WebhookEvent): unknown {
  switch (name) {
    case "event.id": {
      return event.id;
    }
    case "event.type": {
      return event.type;
    }
    case "event.created": {
      return event.at.toISOString();
    }
    case "event.timestamp": {
      return Math.floor(event.at.getTime() / 1000);
    }
    case "now": {
      return new Date().toISOString();
    }
    case "uuid": {
      return crypto.randomUUID();
    }
    case "data": {
      return event.data;
    }
    default: {
      if (!name.startsWith("data.") && !name.startsWith("data[")) return undefined;
      let node: unknown = event.data;
      for (const part of name.slice(5).split(".")) {
        if (!isRecord(node)) return undefined;
        node = node[part];
      }
      return node;
    }
  }
}

/**
 * A body template with its {{...}} variables filled in. Inside a string a variable becomes text;
 * alone in a string ("{{data.amount}}") or outside one it keeps its JSON type, so numbers stay
 * numbers and {{data}} drops in the whole object.
 */
export function renderTemplate(template: string, event: WebhookEvent): string {
  let out = "";
  let inString = false;
  let index = 0;
  while (index < template.length) {
    const char = template[index] ?? "";
    if (char === "{" && template[index + 1] === "{") {
      VARIABLE.lastIndex = index;
      const match = VARIABLE.exec(template);
      if (match?.index === index) {
        const value = variableValue(match[0].slice(2, -2).trim(), event);
        const end = index + match[0].length;
        const whole = inString && out.endsWith('"') && template[end] === '"';
        if (whole && typeof value !== "string") {
          // "{{x}}" with a number, object or nothing: the value replaces the quotes too.
          out = `${out.slice(0, -1)}${JSON.stringify(value ?? null)}`;
          inString = false;
          index = end + 1;
          continue;
        }
        out += inString
          ? JSON.stringify(typeof value === "string" ? value : (JSON.stringify(value) ?? "")).slice(
              1,
              -1,
            )
          : (JSON.stringify(value ?? null) ?? "null");
        index = end;
        continue;
      }
    }
    if (char === "\\" && inString) {
      out += char + (template[index + 1] ?? "");
      index += 2;
      continue;
    }
    if (char === '"') inString = !inString;
    out += char;
    index += 1;
  }
  VARIABLE.lastIndex = 0;
  return out;
}

/** A template that sends what an envelope sends, to start writing one from it. */
export function templateOf(envelope: Envelope): string {
  switch (envelope) {
    case "STRIPE": {
      return `{
  "id": "{{event.id}}",
  "object": "event",
  "api_version": "2024-06-20",
  "created": {{event.timestamp}},
  "type": "{{event.type}}",
  "livemode": false,
  "data": {
    "object": {{data}}
  }
}`;
    }
    case "NONE": {
      return "{{data}}";
    }
    case "MOCKUPAPI":
    case "CUSTOM": {
      break;
    }
  }
  return `{
  "id": "{{event.id}}",
  "type": "{{event.type}}",
  "created": "{{event.created}}",
  "data": {{data}}
}`;
}

/** What one event sends: its type, the variant that chose it and the body as it travels. */
export interface ContentPreview {
  variant: WebhookVariant | null;
  type: string;
  body: string;
}

/**
 * What the content sends for an event's data. With `forced` set, that variant (or null for the
 * webhook's own) is shown whatever the rules say, as the tab being edited.
 */
export function previewOf(
  content: Content,
  event: Omit<WebhookEvent, "type">,
  forced?: WebhookVariant | null,
): ContentPreview {
  const variant = forced === undefined ? variantFor(content, event.data) : forced;
  const type = variant?.eventType || content.eventType;
  const full = { ...event, type };
  const template = variant?.body ?? (content.envelope === "CUSTOM" ? (content.body ?? "") : null);
  if (template === null) {
    return { variant, type, body: JSON.stringify(bodyOf(content.envelope, full), null, 2) };
  }
  const rendered = renderTemplate(template, full);
  try {
    return { variant, type, body: JSON.stringify(JSON.parse(rendered), null, 2) };
  } catch {
    return { variant, type, body: rendered };
  }
}

/** Template variables offered for a body: the event, the top fields of its data and helpers. */
export function variablesOf(data: Record<string, unknown>): string[] {
  return [
    "event.id",
    "event.type",
    "event.created",
    "event.timestamp",
    "data",
    ...Object.keys(data)
      .filter((key) => /^[A-Za-z_][\w-]*$/.test(key))
      .slice(0, 8)
      .map((key) => `data.${key}`),
    "now",
    "uuid",
  ];
}

/** Whether a template reads as JSON once its variables stand for values. */
export function templateIsJson(template: string): boolean {
  try {
    JSON.parse(withoutVariables(template));
    return true;
  } catch {
    return false;
  }
}

/** JSON paths into the data, for the rules' suggestions: $.amount, $.customer.email… */
export function pathsOf(data: unknown, prefix = "$", depth = 0): string[] {
  if (!isRecord(data) || depth > 2) return [];
  const paths: string[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (!/^[A-Za-z_][\w-]*$/.test(key)) continue;
    const path = `${prefix}.${key}`;
    paths.push(path, ...pathsOf(value, path, depth + 1));
  }
  return paths;
}

/** The value a path finds in the data, as a rule reads it. */
export const valueAt = (data: unknown, path: string) => bodyValue(data, path);

export type ContentProblem =
  | { at: "eventType" }
  | { at: "body"; variant: string | null }
  | { at: "variantName"; variant: string }
  | { at: "variantEventType"; variant: string }
  | { at: "ruleKey"; variant: string; rule: string }
  | { at: "ruleValue"; variant: string; rule: string; regex: boolean };

const compiles = (pattern: string) => {
  try {
    return new RegExp(pattern) instanceof RegExp;
  } catch {
    return false;
  }
};

/** What keeps the content from being saved, field by field. */
export function contentProblems(content: Content): ContentProblem[] {
  const problems: ContentProblem[] = [];
  if (content.eventType.trim() === "") problems.push({ at: "eventType" });
  if (content.envelope === "CUSTOM" && !templateIsJson(content.body ?? "")) {
    problems.push({ at: "body", variant: null });
  }
  for (const variant of content.variants) {
    if (variant.name.trim() === "") problems.push({ at: "variantName", variant: variant.id });
    if (variant.eventType.trim() === "") {
      problems.push({ at: "variantEventType", variant: variant.id });
    }
    if (variant.body !== null && !templateIsJson(variant.body)) {
      problems.push({ at: "body", variant: variant.id });
    }
    for (const rule of variant.rules) {
      if (!JSON_PATH.test(rule.key)) {
        problems.push({ at: "ruleKey", variant: variant.id, rule: rule.id });
      }
      const value = rule.value ?? "";
      if (operatorNeedsValue(rule.operator) && value === "") {
        problems.push({ at: "ruleValue", variant: variant.id, rule: rule.id, regex: false });
      } else if (rule.operator === "REGEX" && !compiles(value)) {
        problems.push({ at: "ruleValue", variant: variant.id, rule: rule.id, regex: true });
      }
    }
  }
  return problems;
}
