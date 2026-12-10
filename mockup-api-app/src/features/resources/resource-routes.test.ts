import { describe, expect, it } from "vitest";

import { newField } from "./resource-fields";
import {
  bodyOf,
  curlOf,
  listParamsOf,
  pathFor,
  responseOf,
  routeOf,
  sampleOf,
} from "./resource-routes";

const fields = [
  newField({ name: "id", type: "INTEGER" }),
  newField({ name: "name", type: "STRING" }),
  newField({ name: "level", type: "INTEGER" }),
  newField({ name: "trainerId", type: "INTEGER", references: "/trainers" }),
];
const record = { id: 7, name: "Ana", level: 3, trainerId: 2 };
const page = {
  paginationStyle: "PAGE",
  responseEnvelope: "NONE",
  pageSize: 20,
  total: 45,
} as const;

const names = (style: "PAGE" | "OFFSET" | "CURSOR") =>
  listParamsOf(fields, "id", { paginationStyle: style, pageSize: 20 }).map((param) => param.name);

describe("resource routes", () => {
  it("documents record routes with an id", () => {
    expect(routeOf("/captures", "LIST")).toBe("/captures");
    expect(routeOf("/captures", "DELETE")).toBe("/captures/{id}");
    expect(pathFor("/captures", "GET", 7)).toBe("/captures/7");
  });

  it("builds bodies without the id, and partial ones for updates", () => {
    expect(bodyOf("CREATE", record, "id")).toEqual({ name: "Ana", level: 3, trainerId: 2 });
    expect(bodyOf("UPDATE", record, "id")).toEqual({ name: "Ana", level: 3 });
    expect(bodyOf("GET", record, "id")).toBeNull();
  });

  it("answers lists with an array and deletes with nothing", () => {
    expect(responseOf("LIST", record, page)).toEqual([record]);
    expect(responseOf("DELETE", record, page)).toBeNull();
  });

  it("wraps lists in data and meta when the project asks for it", () => {
    expect(responseOf("LIST", record, { ...page, responseEnvelope: "DATA_META" })).toEqual({
      data: [record],
      meta: { page: 1, size: 20, totalElements: 45, totalPages: 3 },
    });
    expect(
      responseOf("LIST", record, {
        ...page,
        paginationStyle: "OFFSET",
        responseEnvelope: "DATA_META",
      }),
    ).toHaveProperty("meta", { offset: 0, limit: 20, total: 45 });
  });

  it("makes up a sample from the fields when there are no records", () => {
    expect(sampleOf(fields, undefined)).toEqual({ id: 1, name: "texto", level: 1, trainerId: 1 });
    expect(sampleOf(fields, record)).toBe(record);
  });

  it("writes cURL commands with a JSON body", () => {
    expect(curlOf("GET", "http://x/m/a/captures", null)).toBe(
      "curl -X GET 'http://x/m/a/captures'",
    );
    expect(curlOf("POST", "http://x/m/a/captures", { name: "O'Hara" })).toContain(
      String.raw`-d '{"name":"O'\''Hara"}'`,
    );
  });

  it("names paging after the project's style", () => {
    expect(names("PAGE")).toEqual(expect.arrayContaining(["page", "size"]));
    expect(names("OFFSET")).toEqual(expect.arrayContaining(["offset", "limit"]));
    expect(names("CURSOR")).toEqual(expect.arrayContaining(["cursor", "limit"]));
  });

  it("offers expand only with a relation", () => {
    expect(listParamsOf(fields, "id", page).map((param) => param.name)).toContain("expand");
    expect(listParamsOf(fields.slice(0, 3), "id", page).map((param) => param.name)).not.toContain(
      "expand",
    );
  });
});
