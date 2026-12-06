import { describe, expect, it } from "vitest";

import { buildRequest, toCurl, toFetch } from "./request-snippet";

const baseUrl = "https://mock.test/m/abc123";

describe("buildRequest", () => {
  it("fills path parameters with a sample value", () => {
    const request = buildRequest({ baseUrl, method: "GET", pathTemplate: "/pokemon/{id}" });
    expect(request.url).toBe(`${baseUrl}/pokemon/1`);
    expect(request.body).toBeUndefined();
  });

  it("satisfies every rule of the response", () => {
    const request = buildRequest({
      baseUrl,
      method: "POST",
      pathTemplate: "/teams/{id}",
      rules: [
        { source: "PATH_PARAM", key: "id", operator: "EQUALS", value: "999" },
        { source: "QUERY", key: "type", operator: "EQUALS", value: "fire" },
        { source: "HEADER", key: "X-Variant", operator: "EQUALS", value: "shiny" },
        { source: "BODY", key: "$.owner.name", operator: "EQUALS", value: "Ash" },
      ],
    });
    expect(request.url).toBe(`${baseUrl}/teams/999?type=fire`);
    expect(request.headers).toContainEqual(["X-Variant", "shiny"]);
    expect(request.body).toEqual({ owner: { name: "Ash" } });
  });

  it("picks a value that matches a regex rule", () => {
    const request = buildRequest({
      baseUrl,
      method: "GET",
      pathTemplate: "/pokemon/{id}",
      rules: [
        { source: "PATH_PARAM", key: "id", operator: "REGEX", value: String.raw`^(0|\d{4,})$` },
      ],
    });
    expect(request.url).toBe(`${baseUrl}/pokemon/0`);
  });

  it("only applies the first rule when any of them is enough", () => {
    const request = buildRequest({
      baseUrl,
      method: "GET",
      pathTemplate: "/moves",
      matchMode: "ANY",
      rules: [
        { source: "QUERY", key: "a", operator: "EQUALS", value: "1" },
        { source: "QUERY", key: "b", operator: "EQUALS", value: "2" },
      ],
    });
    expect(request.url).toBe(`${baseUrl}/moves?a=1`);
  });

  it("adds the project's credentials unless a rule needs the header missing", () => {
    const auth = { type: "BEARER" as const };
    expect(
      buildRequest({ baseUrl, method: "GET", pathTemplate: "/types", auth }).headers,
    ).toContainEqual(["Authorization", "Bearer <tu-token>"]);
    expect(
      buildRequest({
        baseUrl,
        method: "GET",
        pathTemplate: "/types",
        auth,
        rules: [{ source: "HEADER", key: "Authorization", operator: "NOT_EXISTS", value: "" }],
      }).headers,
    ).toEqual([]);
  });
});

describe("snippets", () => {
  const request = buildRequest({
    baseUrl,
    method: "POST",
    pathTemplate: "/teams",
    rules: [{ source: "BODY", key: "$.name", operator: "EQUALS", value: "Rocket's" }],
  });

  it("writes a cURL command with shell-safe quoting", () => {
    expect(toCurl(request)).toBe(
      [
        `curl -X POST '${baseUrl}/teams'`,
        `  -H 'Content-Type: application/json'`,
        String.raw`  -d '{"name":"Rocket'\''s"}'`,
      ].join(" \\\n"),
    );
  });

  it("writes a fetch call", () => {
    const code = toFetch(request);
    expect(code).toContain(`fetch("${baseUrl}/teams", {`);
    expect(code).toContain(`method: "POST",`);
    expect(code).toContain(`body: JSON.stringify({"name":"Rocket's"}),`);
  });
});
