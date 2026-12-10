import { z } from "zod";

import {
  authDraftOf,
  authDraftSchema,
  checkCustomAuth,
  savedAuthSchema,
  toAuthRequest,
} from "@/features/auth-scheme/auth-scheme";
import type { Schemas } from "@/lib/api/client";

import { HTTP_METHODS } from "../api";
import { isValidPathTemplate } from "../endpoint-schema";

export type EndpointDetail = Schemas["EndpointDetailResponse"];
type RuleSource = Schemas["ResponseRuleDto"]["source"];
type RuleOperator = Schemas["ResponseRuleDto"]["operator"];

export const RULE_SOURCES: readonly RuleSource[] = ["HEADER", "QUERY", "PATH_PARAM", "BODY"];
export const RULE_OPERATORS: readonly RuleOperator[] = [
  "EQUALS",
  "NOT_EQUALS",
  "CONTAINS",
  "REGEX",
  "EXISTS",
  "NOT_EXISTS",
];
export const operatorNeedsValue = (operator: RuleOperator) =>
  operator !== "EXISTS" && operator !== "NOT_EXISTS";

/** Same limits as the server's EndpointRequest, ResponseRequest and RuleRequest. */
export const LIMITS = {
  name: 100,
  description: 1000,
  path: 255,
  responses: 20,
  rules: 20,
  headers: 50,
  body: 60_000,
  delay: 10_000,
} as const;

/** JSON path subset the server accepts for body rules: $, $.user.email, $.items[0].id. */
const JSON_PATH = /^\$(\.[A-Za-z_][A-Za-z0-9_-]*|\[\d+\])*$/;

const isJsonContentType = (contentType: string) => /[/+]json(\s*;|$)/i.test(contentType.trim());

const isValidJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

const compiles = (pattern: string) => {
  try {
    return new RegExp(pattern) instanceof RegExp;
  } catch {
    return false;
  }
};

const ruleSchema = z
  .object({
    source: z.enum(RULE_SOURCES),
    key: z.string().trim().min(1, "errors.required").max(200, "errors.maxLength"),
    operator: z.enum(RULE_OPERATORS),
    value: z.string().max(1000, "errors.maxLength"),
  })
  .superRefine((rule, context) => {
    if (operatorNeedsValue(rule.operator) && rule.value === "") {
      context.addIssue({ code: "custom", path: ["value"], message: "errors.required" });
    }
    if (rule.operator === "REGEX" && rule.value !== "" && !compiles(rule.value)) {
      context.addIssue({ code: "custom", path: ["value"], message: "editor.errors.regex" });
    }
    if (rule.source === "BODY" && !JSON_PATH.test(rule.key)) {
      context.addIssue({ code: "custom", path: ["key"], message: "editor.errors.jsonPath" });
    }
  });

const responseSchema = z
  .object({
    /** Client-side id, so lists keep their identity while reordering. */
    uid: z.string(),
    name: z.string().trim().min(1, "errors.required").max(LIMITS.name, "errors.maxLength"),
    defaultResponse: z.boolean(),
    matchMode: z.enum(["ALL", "ANY"]),
    statusCode: z.number().int().min(100).max(599),
    contentType: z.string().trim().min(1, "errors.required").max(100, "errors.maxLength"),
    headers: z.array(z.object({ name: z.string().trim(), value: z.string() })).max(LIMITS.headers),
    body: z.string().max(LIMITS.body, "errors.maxLength"),
    templated: z.boolean(),
    delayMinMs: z.number().int().min(0).max(LIMITS.delay),
    delayMaxMs: z.number().int().min(0).max(LIMITS.delay),
    failureRate: z.number().int().min(0).max(100),
    failureStatusCode: z.number().int().min(100).max(599),
    rules: z.array(ruleSchema).max(LIMITS.rules),
  })
  .superRefine((response, context) => {
    if (response.delayMinMs > response.delayMaxMs) {
      context.addIssue({ code: "custom", path: ["delayMinMs"], message: "editor.errors.delay" });
    }
    if (
      response.body.trim() !== "" &&
      !response.templated &&
      isJsonContentType(response.contentType) &&
      !isValidJson(response.body)
    ) {
      context.addIssue({ code: "custom", path: ["body"], message: "editor.errors.json" });
    }
    if (!response.defaultResponse && response.rules.length === 0) {
      context.addIssue({ code: "custom", path: ["rules"], message: "editor.errors.noRules" });
    }
  });

export const AUTH_MODES = ["INHERIT", "NONE", "CUSTOM"] as const;

export const endpointFormSchema = z
  .object({
    method: z.enum(HTTP_METHODS),
    pathTemplate: z
      .string()
      .trim()
      .min(1, "errors.required")
      .max(LIMITS.path, "errors.maxLength")
      .refine(isValidPathTemplate, "endpoints.create.invalidPath"),
    name: z.string().trim().min(1, "errors.required").max(LIMITS.name, "errors.maxLength"),
    description: z.string().max(LIMITS.description, "errors.maxLength"),
    enabled: z.boolean(),
    authMode: z.enum(AUTH_MODES),
    /** The endpoint's own scheme and credentials, used when the mode is "CUSTOM". */
    auth: authDraftSchema,
    /** What the server keeps of it, so an empty secret means "keep the stored one". */
    authSaved: savedAuthSchema,
    /** ISO date-time, or "" for no expiry. */
    expiresAt: z.string(),
    responses: z.array(responseSchema).min(1).max(LIMITS.responses),
  })
  .superRefine(checkCustomAuth);

export type EndpointFormValues = z.infer<typeof endpointFormSchema>;
export type ResponseFormValues = EndpointFormValues["responses"][number];
export type RuleFormValues = ResponseFormValues["rules"][number];

export const newUid = () => crypto.randomUUID();

export function newResponse(isDefault: boolean, statusCode = 200): ResponseFormValues {
  return {
    uid: newUid(),
    name: "",
    defaultResponse: isDefault,
    matchMode: "ALL",
    statusCode,
    contentType: "application/json",
    headers: [],
    body: "{}",
    templated: false,
    delayMinMs: 0,
    delayMaxMs: 0,
    failureRate: 0,
    failureStatusCode: 503,
    rules: [],
  };
}

export function newRule(): RuleFormValues {
  return { source: "HEADER", key: "", operator: "EQUALS", value: "" };
}

/** A blank endpoint: GET with one default 200 response. */
export function emptyEndpoint(defaultResponseName: string): EndpointFormValues {
  return {
    method: "GET",
    pathTemplate: "/",
    name: "",
    description: "",
    enabled: true,
    authMode: "INHERIT",
    auth: authDraftOf(null, "API_KEY"),
    authSaved: null,
    expiresAt: "",
    responses: [{ ...newResponse(true), name: defaultResponseName }],
  };
}

/** Form values from a saved endpoint: the default response first, the rest by priority. */
export function fromDetail(detail: EndpointDetail): EndpointFormValues {
  const responses = detail.responses
    .toSorted((a, b) =>
      a.defaultResponse === b.defaultResponse
        ? a.priority - b.priority
        : a.defaultResponse
          ? -1
          : 1,
    )
    .map((response): ResponseFormValues => ({
      uid: response.id,
      name: response.name,
      defaultResponse: response.defaultResponse,
      matchMode: response.matchMode,
      statusCode: response.statusCode,
      contentType: response.contentType,
      headers: Object.entries(response.headers).map(([name, value]) => ({ name, value })),
      body: response.body ?? "",
      templated: response.templated,
      delayMinMs: response.delayMinMs,
      delayMaxMs: response.delayMaxMs,
      failureRate: response.failureRate,
      failureStatusCode: response.failureStatusCode,
      rules: response.rules.map((rule) => ({
        source: rule.source,
        key: rule.key,
        operator: rule.operator,
        value: rule.value ?? "",
      })),
    }));
  return {
    method: detail.method,
    pathTemplate: detail.pathTemplate,
    name: detail.name,
    description: detail.description ?? "",
    enabled: detail.enabled,
    authMode: detail.authMode,
    auth: authDraftOf(detail.auth, detail.auth?.type ?? "API_KEY"),
    authSaved: detail.auth ?? null,
    expiresAt: detail.expiresAt ?? "",
    responses,
  };
}

/** The API request: priorities follow the order of the conditional responses. */
export function toRequest(values: EndpointFormValues): Schemas["EndpointRequest"] {
  let priority = 0;
  return {
    name: values.name,
    method: values.method,
    pathTemplate: values.pathTemplate,
    enabled: values.enabled,
    authMode: values.authMode,
    ...(values.authMode === "CUSTOM" && { auth: toAuthRequest(values.auth) }),
    ...(values.description.trim() && { description: values.description.trim() }),
    ...(values.expiresAt && { expiresAt: values.expiresAt }),
    responses: values.responses.map((response) => {
      if (!response.defaultResponse) {
        priority += 1;
      }
      return {
        name: response.name,
        defaultResponse: response.defaultResponse,
        priority: response.defaultResponse ? 0 : priority,
        matchMode: response.matchMode,
        statusCode: response.statusCode,
        contentType: response.contentType,
        headers: Object.fromEntries(
          response.headers
            .filter((header) => header.name !== "")
            .map((header) => [header.name, header.value]),
        ),
        ...(response.body !== "" && { body: response.body }),
        templated: response.templated,
        delayMinMs: response.delayMinMs,
        delayMaxMs: response.delayMaxMs,
        failureRate: response.failureRate,
        failureStatusCode: response.failureStatusCode,
        rules: response.defaultResponse
          ? []
          : response.rules.map((rule) => ({
              source: rule.source,
              key: rule.key,
              operator: rule.operator,
              ...(operatorNeedsValue(rule.operator) && { value: rule.value }),
            })),
      };
    }),
  };
}

/** Parameter names in a path template: "/pokemon/{id}/moves/{moveId}" gives ["id", "moveId"]. */
export function pathParams(path: string): string[] {
  return [...path.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].flatMap((match) =>
    match[1] ? [match[1]] : [],
  );
}

/** A server field path ("responses[0].rules[1].value") as a form path ("responses.0.rules.1.value"). */
export const formPathOf = (field: string) => field.replaceAll(/\[(\d+)\]/g, ".$1");

/**
 * Conditional responses that can never answer: one placed after another with exactly the same
 * conditions (the earlier one always wins). Returns their indexes in `responses`.
 */
export function unreachableResponses(responses: ResponseFormValues[]): Map<number, number> {
  const seen = new Map<string, number>();
  const unreachable = new Map<number, number>();
  responses.forEach((response, index) => {
    if (response.defaultResponse || response.rules.length === 0) {
      return;
    }
    const signature = `${response.matchMode}|${response.rules
      .map((rule) => `${rule.source}:${rule.key}:${rule.operator}:${rule.value}`)
      .toSorted()
      .join("&")}`;
    const earlier = seen.get(signature);
    if (earlier === undefined) {
      seen.set(signature, index);
    } else {
      unreachable.set(index, earlier);
    }
  });
  return unreachable;
}
