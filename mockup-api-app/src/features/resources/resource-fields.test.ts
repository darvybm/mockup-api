import { describe, expect, it } from "vitest";

import { BASE_PATH, inferFromJson, newField, suggestPath } from "./resource-fields";

describe("resource fields", () => {
  it("infers fields and records from a list", () => {
    const result = inferFromJson(
      JSON.stringify([
        { id: 1, name: "Ash", email: "ash@example.com", score: 9.5, since: "2026-01-02" },
        { id: 2, name: "Misty", score: 7, active: true },
      ]),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.records).toHaveLength(2);
    expect(result.fields).toEqual([
      newField({ name: "id", type: "INTEGER" }),
      newField({ name: "name", generator: "person.fullName" }),
      newField({ name: "email", generator: "internet.email", required: false }),
      newField({ name: "score", type: "NUMBER" }),
      newField({ name: "since", type: "DATE", required: false }),
      newField({ name: "active", type: "BOOLEAN", required: false }),
    ]);
  });

  it("infers nested objects and lists", () => {
    const result = inferFromJson(
      JSON.stringify({ publisher: { name: "Norte" }, tags: ["a", "b"], price: 9.5 }),
    );
    expect(result.ok && result.fields).toEqual([
      newField({
        name: "publisher",
        type: "OBJECT",
        fields: [newField({ name: "name", generator: "person.fullName" })],
      }),
      newField({ name: "tags", type: "ARRAY", args: [2, 2], items: newField() }),
      newField({ name: "price", type: "NUMBER", generator: "commerce.price" }),
    ]);
  });

  it("rejects what is not an object or a list of objects", () => {
    expect(inferFromJson("{nope")).toEqual({ ok: false, error: "invalid" });
    expect(inferFromJson("[1, 2]")).toEqual({ ok: false, error: "shape" });
    expect(inferFromJson("{}")).toEqual({ ok: false, error: "empty" });
  });

  it("suggests a base path from the name", () => {
    expect(suggestPath("Entrenadores Pokémon")).toBe("/entrenadores-pokemon");
    expect(BASE_PATH.test("/v1/items")).toBe(true);
    expect(BASE_PATH.test("/items/{id}")).toBe(false);
  });
});
