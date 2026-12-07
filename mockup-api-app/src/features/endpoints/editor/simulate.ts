import { endpointAuth, type SnippetAuth } from "../request-snippet";
import { reasonOf } from "./constants";
import type { EndpointFormValues } from "./endpoint-form";
import {
  evaluate,
  simulatedDelay,
  simulatedFailure,
  type Evaluation,
  type TestRequest,
} from "./evaluate";

/** What the project adds to every answer: its error format, default latency and protection. */
export interface ProjectRuntime {
  auth: SnippetAuth;
  errorFormat: "PROBLEM_DETAILS" | "SIMPLE";
  defaultDelayMs: number;
}

export type OutcomeKind = "response" | "failure" | "disabled" | "expired" | "auth";

export interface Outcome {
  kind: OutcomeKind;
  status: number;
  headers: [string, string][];
  body: string;
  delayMs: number;
  /** The response chosen by the rules (also set when the call then fails). */
  responseIndex?: number;
  evaluation?: Evaluation;
}

/** The error body the engine writes, in the project's format. */
export function errorBody(
  format: ProjectRuntime["errorFormat"],
  status: number,
  message: string,
  instance: string,
): { contentType: string; body: string } {
  const title = reasonOf(status) || "Error";
  if (format === "SIMPLE") {
    return {
      contentType: "application/json",
      body: JSON.stringify({ status, error: title, message }, null, 2),
    };
  }
  return {
    contentType: "application/problem+json",
    body: JSON.stringify(
      {
        type: "about:blank",
        title,
        status,
        detail: message,
        instance,
      },
      null,
      2,
    ),
  };
}

function rejection(
  kind: OutcomeKind,
  status: number,
  message: string,
  runtime: ProjectRuntime,
  instance: string,
  extra: [string, string][] = [],
): Outcome {
  const { contentType, body } = errorBody(runtime.errorFormat, status, message, instance);
  return { kind, status, headers: [["Content-Type", contentType], ...extra], body, delayMs: 0 };
}

const header = (request: TestRequest, name: string) =>
  request.headers.find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1]?.trim() ?? "";

/**
 * Whether the request brings the credentials the project asks for. Only their presence is
 * checked here; the server also verifies the key, token or password.
 */
function missingCredentials(auth: SnippetAuth, request: TestRequest): [string, string] | null {
  switch (auth.type) {
    case "API_KEY":
      return header(request, auth.apiKeyHeader || "X-API-Key")
        ? null
        : ["Missing or invalid API key", ""];
    case "BEARER":
      return /^bearer\s+\S/i.test(header(request, "Authorization"))
        ? null
        : ["Missing or invalid bearer token", "Bearer"];
    case "BASIC":
      return /^basic\s+\S/i.test(header(request, "Authorization"))
        ? null
        : ["Missing or invalid credentials", 'Basic realm="mockupapi"'];
    default:
      return null;
  }
}

/**
 * What the engine would answer to a request with the endpoint as it is on screen: the same
 * checks in the same order (enabled, expiry, authentication, rules), then latency and failures.
 */
export function simulate(
  values: EndpointFormValues,
  request: TestRequest,
  runtime: ProjectRuntime,
  instance: string,
  now: number,
  random: () => number = Math.random,
): Outcome {
  if (!values.enabled) {
    return rejection("disabled", 404, "No endpoint matches this path", runtime, instance);
  }
  if (values.expiresAt && Date.parse(values.expiresAt) <= now) {
    return rejection("expired", 410, "This endpoint has expired", runtime, instance);
  }
  const auth = endpointAuth(values, runtime.auth);
  if (auth) {
    const missing = missingCredentials(auth, request);
    if (missing) {
      const [message, challenge] = missing;
      return rejection(
        "auth",
        401,
        message,
        runtime,
        instance,
        challenge ? [["WWW-Authenticate", challenge]] : [],
      );
    }
  }

  const evaluation = evaluate(values.responses, request);
  const response = values.responses[evaluation.winner];
  if (!response)
    return rejection("disabled", 404, "No endpoint matches this path", runtime, instance);
  const delayMs = simulatedDelay(response, runtime.defaultDelayMs, random);

  if (simulatedFailure(response, random)) {
    const failure = rejection(
      "failure",
      response.failureStatusCode,
      "Simulated failure",
      runtime,
      instance,
    );
    return { ...failure, delayMs, responseIndex: evaluation.winner, evaluation };
  }

  return {
    kind: "response",
    status: response.statusCode,
    headers: [
      ["Content-Type", response.contentType],
      ...response.headers
        .filter((pair) => pair.name.trim() !== "")
        .map((pair): [string, string] => [pair.name, pair.value]),
    ],
    body: response.body,
    delayMs,
    responseIndex: evaluation.winner,
    evaluation,
  };
}
