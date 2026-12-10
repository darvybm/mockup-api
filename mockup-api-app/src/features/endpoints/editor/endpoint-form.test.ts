import { describe, expect, it } from "vitest";

import {
  emptyEndpoint,
  formPathOf,
  fromDetail,
  newResponse,
  pathParams,
  toRequest,
  unreachableResponses,
  type EndpointDetail,
  type ResponseFormValues,
} from "./endpoint-form";

const conditional = (key: string, value: string): ResponseFormValues => ({
  ...newResponse(false, 404),
  name: key,
  rules: [{ source: "HEADER", key, operator: "EQUALS", value }],
});

describe("endpoint form", () => {
  it("numbers the conditional responses by their order", () => {
    const values = {
      ...emptyEndpoint("Por defecto"),
      responses: [
        { ...newResponse(true), name: "OK" },
        conditional("X-A", "1"),
        conditional("X-B", "2"),
      ],
    };
    const request = toRequest(values);

    expect(request.responses.map((response) => response.priority)).toEqual([0, 1, 2]);
    expect(request.responses[0]?.rules).toEqual([]);
  });

  it("drops the value of rules that do not need one, and empty header names", () => {
    const response: ResponseFormValues = {
      ...newResponse(false),
      name: "Debug",
      headers: [
        { name: "X-Trace", value: "1" },
        { name: "", value: "ignored" },
      ],
      rules: [{ source: "QUERY", key: "debug", operator: "EXISTS", value: "stale" }],
    };
    const [, sent] = toRequest({
      ...emptyEndpoint("OK"),
      responses: [newResponse(true), response],
    }).responses;

    expect(sent?.headers).toEqual({ "X-Trace": "1" });
    expect(sent?.rules).toEqual([{ source: "QUERY", key: "debug", operator: "EXISTS" }]);
  });

  it("puts the default response first and the rest by priority", () => {
    const base = {
      id: "r",
      matchMode: "ALL" as const,
      contentType: "application/json",
      headers: {},
      body: null,
      templated: false,
      delayMinMs: 0,
      delayMaxMs: 0,
      failureRate: 0,
      failureStatusCode: 503,
      rules: [],
    };
    const detail: EndpointDetail = {
      id: "e",
      projectId: "p",
      name: "Pokémon",
      description: null,
      method: "GET",
      pathTemplate: "/pokemon/{id}",
      enabled: true,
      expiresAt: null,
      authMode: "INHERIT",
      createdAt: "",
      updatedAt: "",
      responses: [
        { ...base, id: "b", name: "Second", defaultResponse: false, priority: 2, statusCode: 410 },
        { ...base, id: "d", name: "Default", defaultResponse: true, priority: 0, statusCode: 200 },
        { ...base, id: "a", name: "First", defaultResponse: false, priority: 1, statusCode: 404 },
      ],
    };

    expect(fromDetail(detail).responses.map((response) => response.name)).toEqual([
      "Default",
      "First",
      "Second",
    ]);
  });

  it("finds path parameters and maps server field paths", () => {
    expect(pathParams("/pokemon/{id}/moves/{moveId}")).toEqual(["id", "moveId"]);
    expect(formPathOf("responses[1].rules[0].value")).toBe("responses.1.rules.0.value");
  });

  it("flags a response hidden behind an earlier one with the same conditions", () => {
    const responses = [newResponse(true), conditional("X-A", "1"), conditional("X-A", "1")];

    expect(unreachableResponses(responses)).toEqual(new Map([[2, 1]]));
  });
});
