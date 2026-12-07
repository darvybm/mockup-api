import { describe, expect, it } from "vitest";

import { findRoute, matchPath } from "./route-match";

const endpoints = [
  { method: "GET", pathTemplate: "/pokemon/{id}" },
  { method: "GET", pathTemplate: "/pokemon/legendary" },
  { method: "POST", pathTemplate: "/pokemon" },
];

describe("route matching", () => {
  it("reads the path parameters", () => {
    expect(matchPath("/pokemon/{id}/moves", "/pokemon/25/moves")).toEqual({ id: "25" });
    expect(matchPath("/pokemon/{id}", "/pokemon/25/moves")).toBeNull();
  });

  it("prefers literal segments over parameters", () => {
    expect(findRoute(endpoints, "GET", "/pokemon/legendary")).toMatchObject({
      kind: "found",
      endpoint: { pathTemplate: "/pokemon/legendary" },
    });
    expect(findRoute(endpoints, "GET", "/pokemon/25")).toMatchObject({ params: { id: "25" } });
  });

  it("tells which methods a path allows", () => {
    expect(findRoute(endpoints, "DELETE", "/pokemon")).toEqual({
      kind: "wrongMethod",
      allow: ["POST"],
    });
    expect(findRoute(endpoints, "GET", "/berries")).toEqual({ kind: "none" });
  });
});
