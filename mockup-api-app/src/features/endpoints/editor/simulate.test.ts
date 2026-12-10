import { describe, expect, it } from "vitest";

import { emptyEndpoint, type EndpointFormValues } from "./endpoint-form";
import type { TestRequest } from "./evaluate";
import { simulate, type ProjectRuntime } from "./simulate";

const runtime: ProjectRuntime = {
  auth: { type: "NONE" },
  errorFormat: "PROBLEM_DETAILS",
  defaultDelayMs: 40,
};
const request: TestRequest = { params: {}, query: [], headers: [], body: "" };
const now = Date.parse("2026-12-06T12:00:00Z");

const endpoint = (overrides: Partial<EndpointFormValues> = {}): EndpointFormValues => ({
  ...emptyEndpoint("OK"),
  name: "Tipos",
  pathTemplate: "/types",
  ...overrides,
});

describe("simulate", () => {
  it("answers with the chosen response and the project default latency", () => {
    const outcome = simulate(endpoint(), request, runtime, "/m/abc/types", now);
    expect(outcome).toMatchObject({ kind: "response", status: 200, delayMs: 40, responseIndex: 0 });
  });

  it("does not serve a disabled endpoint", () => {
    const outcome = simulate(endpoint({ enabled: false }), request, runtime, "/m/abc/types", now);
    expect(outcome).toMatchObject({ kind: "disabled", status: 404 });
  });

  it("asks for the endpoint's own credentials instead of the project ones", () => {
    const custom = endpoint({
      authMode: "CUSTOM",
      auth: { ...emptyEndpoint("OK").auth, type: "BASIC", basicUsername: "root" },
    });
    const withApiKey = { ...request, headers: [["X-API-Key", "k"]] as [string, string][] };
    const apiKeyRuntime: ProjectRuntime = { ...runtime, auth: { type: "API_KEY" } };

    expect(simulate(custom, withApiKey, apiKeyRuntime, "/m/abc/types", now)).toMatchObject({
      kind: "auth",
      status: 401,
    });
    const withBasic = {
      ...request,
      headers: [["Authorization", "Basic cm9vdDpz"]] as [string, string][],
    };
    expect(simulate(custom, withBasic, apiKeyRuntime, "/m/abc/types", now)).toMatchObject({
      kind: "response",
      status: 200,
    });
  });

  it("answers 410 once the endpoint has expired", () => {
    const expired = endpoint({ expiresAt: "2026-12-05T12:00:00Z" });
    expect(simulate(expired, request, runtime, "/m/abc/types", now)).toMatchObject({
      kind: "expired",
      status: 410,
    });
  });

  it("asks for the project's credentials unless the endpoint opts out", () => {
    const bearer = { ...runtime, auth: { type: "BEARER" as const } };
    const outcome = simulate(endpoint(), request, bearer, "/m/abc/types", now);
    expect(outcome).toMatchObject({ kind: "auth", status: 401 });
    expect(outcome.headers).toContainEqual(["WWW-Authenticate", "Bearer"]);
    expect(
      simulate(endpoint({ authMode: "NONE" }), request, bearer, "/m/abc/types", now).kind,
    ).toBe("response");
    const withToken = {
      ...request,
      headers: [["Authorization", "Bearer abc"]] as [string, string][],
    };
    expect(simulate(endpoint(), withToken, bearer, "/m/abc/types", now).kind).toBe("response");
  });

  it("fails with the failure code in the project's error format", () => {
    const values = endpoint();
    values.responses[0] = { ...values.responses[0]!, failureRate: 100, failureStatusCode: 503 };
    const outcome = simulate(
      values,
      request,
      { ...runtime, errorFormat: "SIMPLE" },
      "/m/abc/types",
      now,
    );
    expect(outcome).toMatchObject({ kind: "failure", status: 503, responseIndex: 0 });
    expect(JSON.parse(outcome.body)).toMatchObject({ status: 503, message: "Simulated failure" });
  });
});
