import { describe, expect, it } from "vitest";

import { inferSchema, pluralize, publicIdFor } from "./infer-schema";

describe("inferSchema", () => {
  it("infers the type of each field and leaves the id out", () => {
    const result = inferSchema(
      JSON.stringify({
        id: 7,
        name: "Ana",
        age: 31,
        balance: 10.5,
        active: true,
        email: "ana@example.com",
        joinedAt: "2026-11-18",
        avatar: "https://example.com/a.png",
        tags: ["a"],
        address: { city: "Lima" },
      }),
    );

    expect(result.ok && result.fields.map((field) => [field.name, field.type])).toEqual([
      ["name", "string"],
      ["age", "integer"],
      ["balance", "decimal"],
      ["active", "boolean"],
      ["email", "email"],
      ["joinedAt", "date"],
      ["avatar", "url"],
      ["tags", "array"],
      ["address", "object"],
    ]);
  });

  it("reads the first item of a list and detects foreign keys", () => {
    const result = inferSchema('[{"title":"Hola","categoryId":3},{"title":"Otro","categoryId":1}]');

    expect(result.ok && result.fields[1]).toEqual({
      name: "categoryId",
      type: "integer",
      references: "categories",
    });
  });

  it("reports invalid JSON and bodies that are not objects", () => {
    expect(inferSchema("{ name: }")).toEqual({ ok: false, error: "syntax" });
    expect(inferSchema("[1, 2]")).toEqual({ ok: false, error: "shape" });
    expect(inferSchema("{}")).toEqual({ ok: false, error: "shape" });
  });
});

describe("helpers", () => {
  it("pluralizes resource names", () => {
    expect(["author", "category", "box", "status"].map(pluralize)).toEqual([
      "authors",
      "categories",
      "boxes",
      "statuses",
    ]);
  });

  it("gives the same body the same public id", () => {
    expect(publicIdFor('{"a":1}')).toBe(publicIdFor('{"a":1}'));
    expect(publicIdFor('{"a":1}')).toHaveLength(6);
  });
});
