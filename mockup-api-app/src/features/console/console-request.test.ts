import { describe, expect, it } from "vitest";

import { toCode } from "./console-code";
import {
  EMPTY_REQUEST,
  fromUrlText,
  isConsoleRequest,
  NO_AUTH,
  outgoing,
  row,
  urlText,
  withDefaultHeaders,
  type ConsoleRequest,
} from "./console-request";

const request: ConsoleRequest = {
  ...EMPTY_REQUEST,
  method: "POST",
  path: "/books",
  query: [row("page", "2"), row("draft", "true", false)],
  headers: [row("Accept", "application/json"), row("X-Trace", "1", false)],
  body: '{"title":"Dune"}',
  auth: { ...NO_AUTH, type: "BEARER", token: "abc" },
};

describe("console request", () => {
  it("shows only the enabled query in the URL bar", () => {
    expect(urlText(request)).toBe("/books?page=2");
  });

  it("reads the URL bar and keeps the disabled rows", () => {
    const next = fromUrlText("/books?page=3&lang=es", request);
    expect(next.path).toBe("/books");
    expect(next.query).toEqual([row("page", "3"), row("lang", "es"), row("draft", "true", false)]);
  });

  it("sends the enabled rows plus the auth header under the mock base", () => {
    expect(outgoing("abc123", request)).toEqual({
      method: "POST",
      url: "/m/abc123/books?page=2",
      headers: [
        ["Accept", "application/json"],
        ["Authorization", "Bearer abc"],
      ],
      body: '{"title":"Dune"}',
    });
  });

  it("adds the missing default headers", () => {
    expect(withDefaultHeaders("POST", [["accept", "text/plain"]])).toEqual([
      row("Content-Type", "application/json"),
      row("accept", "text/plain"),
    ]);
  });

  it("accepts only well formed requests from the router state", () => {
    expect(isConsoleRequest(EMPTY_REQUEST)).toBe(true);
    expect(isConsoleRequest({ ...EMPTY_REQUEST, method: "TRACE" })).toBe(false);
    expect(isConsoleRequest({ ...EMPTY_REQUEST, query: [["a", "b"]] })).toBe(false);
    expect(isConsoleRequest(null)).toBe(false);
  });
});

describe("console code", () => {
  const out = outgoing("abc123", request);

  it("writes cURL with the absolute URL", () => {
    expect(toCode("curl", out, "http://localhost")).toBe(
      [
        "curl -X POST 'http://localhost/m/abc123/books?page=2'",
        "  -H 'Accept: application/json'",
        "  -H 'Authorization: Bearer abc'",
        `  -d '{"title":"Dune"}'`,
      ].join(" \\\n"),
    );
  });

  it("writes the JSON body as an object in fetch and axios", () => {
    expect(toCode("fetch", out, "")).toContain(
      'body: JSON.stringify({\n    "title": "Dune"\n  }),',
    );
    expect(toCode("axios", out, "")).toContain('method: "post",');
  });
});
