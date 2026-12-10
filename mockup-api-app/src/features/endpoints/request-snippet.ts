import type { HttpMethod } from "./api";
import type { EndpointFormValues, RuleFormValues } from "./editor/endpoint-form";

export type SnippetFormat = "curl" | "fetch";

/** How the project protects its mocks, to add the matching credentials placeholder. */
export interface SnippetAuth {
  type: "NONE" | "API_KEY" | "BEARER" | "BASIC";
  apiKeyHeader?: string | null;
}

/**
 * The authentication a request to the endpoint needs: the project one, none, or the endpoint's
 * own scheme.
 */
export function endpointAuth(
  values: Pick<EndpointFormValues, "authMode" | "auth">,
  projectAuth: SnippetAuth | undefined,
): SnippetAuth | undefined {
  switch (values.authMode) {
    case "NONE":
      return undefined;
    case "CUSTOM":
      return { type: values.auth.type, apiKeyHeader: values.auth.apiKeyHeader };
    default:
      return projectAuth;
  }
}

export interface SnippetRequest {
  method: HttpMethod;
  url: string;
  headers: [string, string][];
  /** JSON body, or undefined to send none. */
  body?: unknown;
}

const WITH_BODY = new Set<HttpMethod>(["POST", "PUT", "PATCH"]);
const DEFAULT_PARAM = "1";
/** Values tried, in order, to satisfy a regex rule. */
const REGEX_CANDIDATES = ["1", "0", "9999", "abc", "admin", "true", "2026-01-01"];

/** A value that satisfies a regex rule, if a simple one does. */
function sampleFor(pattern: string): string {
  const literal = pattern.replace(/^\^/, "").replace(/\$$/, "");
  if (/^[\w-]+$/.test(literal)) return literal;
  try {
    const regex = new RegExp(pattern);
    return REGEX_CANDIDATES.find((candidate) => regex.test(candidate)) ?? "valor";
  } catch {
    return "valor";
  }
}

/** The value to send so that a rule holds, or null when the field must be left out. */
function valueFor(rule: RuleFormValues): string | null {
  switch (rule.operator) {
    case "EQUALS":
    case "CONTAINS":
      return rule.value;
    case "NOT_EQUALS":
      return rule.value === "otro" ? "otro-valor" : "otro";
    case "REGEX":
      return sampleFor(rule.value);
    case "EXISTS":
      return "valor";
    default:
      // NOT_EXISTS: the field must be left out.
      return null;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Sets a value at a simple JSON path such as $.user.email, creating the objects on the way. */
function setAtPath(target: Record<string, unknown>, path: string, value: unknown) {
  const keys = path
    .replace(/^\$\.?/, "")
    .split(".")
    .filter(Boolean);
  const last = keys.pop();
  if (last === undefined) return;
  let node = target;
  for (const key of keys) {
    const child = node[key];
    if (isObject(child)) {
      node = child;
    } else {
      const created: Record<string, unknown> = {};
      node[key] = created;
      node = created;
    }
  }
  node[last] = value;
}

/** The header a request needs for an auth scheme, with a placeholder for the secret. */
export function authHeader(auth: SnippetAuth | undefined): [string, string] | undefined {
  switch (auth?.type) {
    case "API_KEY":
      return [auth.apiKeyHeader || "X-API-Key", "<tu-api-key>"];
    case "BEARER":
      return ["Authorization", "Bearer <tu-token>"];
    case "BASIC":
      return ["Authorization", "Basic <usuario:contraseña en base64>"];
    default:
      return undefined;
  }
}

interface RequestInput {
  method: HttpMethod;
  pathTemplate: string;
  auth?: SnippetAuth;
  rules?: RuleFormValues[];
  matchMode?: "ALL" | "ANY";
}

/** The parts of a request, before they are put into a URL. */
export interface RequestParts {
  params: Record<string, string>;
  query: [string, string][];
  headers: [string, string][];
  /** JSON body, or undefined to send none. */
  body?: Record<string, unknown>;
}

/**
 * The parts of a request to an endpoint. With rules, they carry the headers, query, path
 * parameters and body fields that make them hold (only the first one when any is enough).
 */
export function buildParts({
  method,
  pathTemplate,
  auth,
  rules = [],
  matchMode = "ALL",
}: RequestInput): RequestParts {
  const applied = matchMode === "ANY" ? rules.slice(0, 1) : rules;
  const params: Record<string, string> = {};
  for (const [, name] of pathTemplate.matchAll(/\{([^}]+)\}/g)) {
    if (name) params[name] = DEFAULT_PARAM;
  }
  const query = new Map<string, string>();
  const headers = new Map<string, [string, string]>();
  let body: Record<string, unknown> | undefined = WITH_BODY.has(method) ? {} : undefined;

  const credentials = authHeader(auth);
  if (credentials) headers.set(credentials[0].toLowerCase(), credentials);

  for (const rule of applied) {
    const value = valueFor(rule);
    switch (rule.source) {
      case "PATH_PARAM":
        if (value !== null) params[rule.key] = value;
        break;
      case "QUERY":
        if (value === null) query.delete(rule.key);
        else query.set(rule.key, value);
        break;
      case "HEADER":
        if (value === null) headers.delete(rule.key.toLowerCase());
        else headers.set(rule.key.toLowerCase(), [rule.key, value]);
        break;
      case "BODY":
        body ??= {};
        if (value !== null) setAtPath(body, rule.key, value);
        break;
    }
  }

  return { params, query: [...query.entries()], headers: [...headers.values()], body };
}

/** A full request to an endpoint at the given base URL; see {@link buildParts}. */
export function buildRequest({
  baseUrl,
  ...input
}: RequestInput & { baseUrl: string }): SnippetRequest {
  const parts = buildParts(input);
  const path = input.pathTemplate.replace(/\{([^}]+)\}/g, (_match, name: string) =>
    encodeURIComponent(parts.params[name] ?? DEFAULT_PARAM),
  );
  const search = new URLSearchParams(parts.query).toString();
  const headers = [...parts.headers];
  if (parts.body !== undefined) headers.unshift(["Content-Type", "application/json"]);
  return {
    method: input.method,
    url: `${baseUrl}${path}${search ? `?${search}` : ""}`,
    headers,
    body: parts.body,
  };
}

const shellQuote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;

export function toCurl(request: SnippetRequest): string {
  const lines = [`curl -X ${request.method} ${shellQuote(request.url)}`];
  for (const [name, value] of request.headers)
    lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
  if (request.body !== undefined) lines.push(`  -d ${shellQuote(JSON.stringify(request.body))}`);
  return lines.join(" \\\n");
}

export function toFetch(request: SnippetRequest): string {
  const options = [`  method: "${request.method}",`];
  if (request.headers.length > 0) {
    const headers = request.headers
      .map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`)
      .join("\n");
    options.push(`  headers: {\n${headers}\n  },`);
  }
  if (request.body !== undefined) {
    options.push(`  body: JSON.stringify(${JSON.stringify(request.body)}),`);
  }
  return [
    `const response = await fetch(${JSON.stringify(request.url)}, {`,
    ...options,
    "});",
    "const data = await response.json();",
  ].join("\n");
}

export const toSnippet = (format: SnippetFormat, request: SnippetRequest) =>
  format === "curl" ? toCurl(request) : toFetch(request);

/** A request with the `requests` library, the usual way to call an API from Python. */
export function toPython(request: SnippetRequest): string {
  const headers = request.headers.filter(([name]) => name.toLowerCase() !== "content-type");
  const args = [`    ${JSON.stringify(request.url)},`];
  if (headers.length > 0) {
    const entries = headers.map(
      ([name, value]) => `        ${JSON.stringify(name)}: ${JSON.stringify(value)},`,
    );
    args.push(`    headers={\n${entries.join("\n")}\n    },`);
  }
  if (request.body !== undefined) {
    const json = JSON.stringify(request.body, null, 4)
      .replaceAll("true", "True")
      .replaceAll("false", "False")
      .replaceAll("null", "None")
      .split("\n")
      .join("\n    ");
    args.push(`    json=${json},`);
  }
  return [
    "import requests",
    "",
    `response = requests.${request.method.toLowerCase()}(`,
    ...args,
    ")",
    "print(response.status_code, response.text)",
  ].join("\n");
}

/** A request with java.net.http, built into Java 11 and later. */
export function toJava(request: SnippetRequest): string {
  const body =
    request.body === undefined
      ? "HttpRequest.BodyPublishers.noBody()"
      : `HttpRequest.BodyPublishers.ofString(${JSON.stringify(JSON.stringify(request.body))})`;
  return [
    "HttpClient client = HttpClient.newHttpClient();",
    "HttpRequest request = HttpRequest.newBuilder()",
    `    .uri(URI.create(${JSON.stringify(request.url)}))`,
    ...request.headers.map(
      ([name, value]) => `    .header(${JSON.stringify(name)}, ${JSON.stringify(value)})`,
    ),
    `    .method(${JSON.stringify(request.method)}, ${body})`,
    "    .build();",
    "HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());",
    'System.out.println(response.statusCode() + " " + response.body());',
  ].join("\n");
}
