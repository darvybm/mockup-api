import { describe, expect, it } from "vitest";

import { newResponse, type ResponseFormValues, type RuleFormValues } from "./endpoint-form";
import {
  bodyValue,
  evaluate,
  simulatedDelay,
  simulatedFailure,
  type TestRequest,
} from "./evaluate";

const request = (overrides: Partial<TestRequest> = {}): TestRequest => ({
  params: { id: "25" },
  query: [],
  headers: [],
  body: "",
  ...overrides,
});

const conditional = (
  name: string,
  rules: RuleFormValues[],
  matchMode: "ALL" | "ANY" = "ALL",
): ResponseFormValues => ({ ...newResponse(false, 200), name, rules, matchMode });

const responses: ResponseFormValues[] = [
  { ...newResponse(true), name: "OK" },
  conditional("Shiny", [
    { source: "HEADER", key: "X-Variant", operator: "EQUALS", value: "shiny" },
  ]),
  conditional("Not found", [
    { source: "PATH_PARAM", key: "id", operator: "REGEX", value: String.raw`^(0|\d{4,})$` },
  ]),
];

describe("evaluate", () => {
  it("answers with the default response when no rule holds", () => {
    const result = evaluate(responses, request());
    expect(result.winner).toBe(0);
    expect(result.checked.map((check) => check.matched)).toEqual([false, false]);
  });

  it("picks the first conditional response whose rules hold", () => {
    const result = evaluate(
      responses,
      request({ params: { id: "0" }, headers: [["x-variant", "shiny"]] }),
    );
    expect(result.winner).toBe(1);
    expect(result.checked).toHaveLength(1);
  });

  it("reads header names without case, but query names with it", () => {
    const rules: RuleFormValues[] = [
      { source: "QUERY", key: "Type", operator: "EXISTS", value: "" },
    ];
    const result = evaluate(
      [responses[0]!, conditional("Q", rules)],
      request({ query: [["type", "fire"]] }),
    );
    expect(result.winner).toBe(0);
  });

  it("needs only one rule in ANY mode", () => {
    const any = conditional(
      "Any",
      [
        { source: "QUERY", key: "a", operator: "EQUALS", value: "1" },
        { source: "QUERY", key: "b", operator: "EQUALS", value: "2" },
      ],
      "ANY",
    );
    expect(evaluate([responses[0]!, any], request({ query: [["b", "2"]] })).winner).toBe(1);
  });

  it("treats a missing value as not equal", () => {
    const rule: RuleFormValues = {
      source: "HEADER",
      key: "X-Role",
      operator: "NOT_EQUALS",
      value: "admin",
    };
    const result = evaluate([responses[0]!, conditional("Guest", [rule])], request());
    expect(result.winner).toBe(1);
    expect(result.checked[0]?.rules[0]?.actual).toBeNull();
  });
});

describe("bodyValue", () => {
  const body = { user: { email: "ash@pokemon.test" }, items: [{ id: 7 }], empty: null };

  it("resolves fields and array items", () => {
    expect(bodyValue(body, "$.user.email")).toBe("ash@pokemon.test");
    expect(bodyValue(body, "$.items[0].id")).toBe("7");
    expect(bodyValue(body, "$.items")).toBe('[{"id":7}]');
  });

  it("returns null for missing values, null and malformed paths", () => {
    expect(bodyValue(body, "$.user.name")).toBeNull();
    expect(bodyValue(body, "$.empty")).toBeNull();
    expect(bodyValue(body, "user.email")).toBeNull();
    expect(bodyValue(undefined, "$.user")).toBeNull();
  });
});

describe("simulation", () => {
  const response = { ...newResponse(false), delayMinMs: 100, delayMaxMs: 200, failureRate: 30 };

  it("uses the project default when the response has no delay", () => {
    expect(simulatedDelay(newResponse(false), 80)).toBe(80);
  });

  it("picks a delay inside the range", () => {
    expect(simulatedDelay(response, 0, () => 0)).toBe(100);
    expect(simulatedDelay(response, 0, () => 0.999)).toBe(200);
  });

  it("fails as often as the failure rate says", () => {
    expect(simulatedFailure(response, () => 0.29)).toBe(true);
    expect(simulatedFailure(response, () => 0.3)).toBe(false);
  });
});
