import type { ResponseFormValues, RuleFormValues } from "./endpoint-form";

/** A request to try against the endpoint, as typed in the test panel. */
export interface TestRequest {
  params: Record<string, string>;
  query: [string, string][];
  headers: [string, string][];
  body: string;
}

export interface RuleCheck {
  rule: RuleFormValues;
  /** The value found in the request, or null when it is missing. */
  actual: string | null;
  matched: boolean;
}

export interface ResponseCheck {
  index: number;
  matched: boolean;
  rules: RuleCheck[];
}

export interface Evaluation {
  /** Index of the response that answers. */
  winner: number;
  /** The conditional responses in the order the engine checks them, up to the winner. */
  checked: ResponseCheck[];
}

/** Longest input a regex is tried against, as on the server. */
const MAX_REGEX_INPUT = 10_000;
const JSON_PATH_TOKEN = /\.([A-Za-z_][\w-]*)|\[(\d+)\]/y;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseBody(body: string): unknown {
  if (body.trim() === "") return undefined;
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

/**
 * Resolves a JSON path such as $.user.email or $.items[0].id, like the server: scalars as text,
 * objects and arrays as compact JSON, missing values and null as null.
 */
export function bodyValue(root: unknown, path: string): string | null {
  if (root === undefined || !path.startsWith("$")) return null;
  let node: unknown = root;
  let position = 1;
  while (position < path.length) {
    JSON_PATH_TOKEN.lastIndex = position;
    const token = JSON_PATH_TOKEN.exec(path);
    if (!token) return null;
    if (token[1] !== undefined) {
      if (!isRecord(node)) return null;
      node = node[token[1]];
    } else {
      if (!Array.isArray(node)) return null;
      node = node[Number(token[2])];
    }
    if (node === undefined) return null;
    position = JSON_PATH_TOKEN.lastIndex;
  }
  if (node === null) return null;
  if (typeof node === "string") return node;
  // Numbers and booleans as text, objects and arrays as compact JSON.
  return JSON.stringify(node);
}

function find(pairs: [string, string][], name: string, ignoreCase: boolean): string | null {
  const wanted = ignoreCase ? name.toLowerCase() : name;
  const pair = pairs.find(([key]) => (ignoreCase ? key.toLowerCase() : key) === wanted);
  return pair ? pair[1] : null;
}

function matchesRegex(pattern: string, actual: string): boolean {
  if (actual.length > MAX_REGEX_INPUT) return false;
  try {
    return new RegExp(pattern).test(actual);
  } catch {
    return false;
  }
}

export function checkRule(rule: RuleFormValues, request: TestRequest, body: unknown): RuleCheck {
  let actual: string | null;
  switch (rule.source) {
    case "HEADER":
      actual = find(request.headers, rule.key, true);
      break;
    case "QUERY":
      actual = find(request.query, rule.key, false);
      break;
    case "PATH_PARAM":
      actual = request.params[rule.key] ?? null;
      break;
    default:
      actual = bodyValue(body, rule.key);
  }
  const expected = rule.value;
  let matched: boolean;
  switch (rule.operator) {
    case "EXISTS":
      matched = actual !== null;
      break;
    case "NOT_EXISTS":
      matched = actual === null;
      break;
    case "EQUALS":
      matched = actual === expected;
      break;
    case "NOT_EQUALS":
      matched = actual === null || actual !== expected;
      break;
    case "CONTAINS":
      matched = actual !== null && actual.includes(expected);
      break;
    default:
      matched = actual !== null && matchesRegex(expected, actual);
  }
  return { rule, actual, matched };
}

/**
 * Which response answers a request, as the engine decides it: the first conditional response,
 * in priority order, whose rules hold (all or any), or else the default one.
 */
export function evaluate(responses: ResponseFormValues[], request: TestRequest): Evaluation {
  const body = parseBody(request.body);
  const checked: ResponseCheck[] = [];
  for (const [index, response] of responses.entries()) {
    if (response.defaultResponse) continue;
    const rules = response.rules.map((rule) => checkRule(rule, request, body));
    const matched =
      rules.length > 0 &&
      (response.matchMode === "ALL"
        ? rules.every((check) => check.matched)
        : rules.some((check) => check.matched));
    checked.push({ index, matched, rules });
    if (matched) return { winner: index, checked };
  }
  const fallback = responses.findIndex((response) => response.defaultResponse);
  return { winner: Math.max(fallback, 0), checked };
}

/** Simulated latency for a response: its range, or the project default when it has none. */
export function simulatedDelay(
  response: ResponseFormValues,
  projectDefaultMs: number,
  random: () => number = Math.random,
): number {
  const { delayMinMs: min, delayMaxMs: max } = response;
  if (min === 0 && max === 0) return projectDefaultMs;
  return min === max ? min : min + Math.floor(random() * (max - min + 1));
}

/** Whether this call fails, according to the response failure rate (0 to 100 %). */
export function simulatedFailure(
  response: ResponseFormValues,
  random: () => number = Math.random,
): boolean {
  return response.failureRate > 0 && Math.floor(random() * 100) < response.failureRate;
}
