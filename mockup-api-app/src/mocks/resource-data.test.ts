import { describe, expect, it } from "vitest";

import { GENERATORS, SOURCE_GENERATORS, STREAM_GENERATORS } from "@/features/resources/generators";
import { newField } from "@/features/resources/resource-fields";

import { generateRecords, KNOWN_GENERATORS } from "./resource-data";

describe("resource data", () => {
  it("runs every generator of the catalog", () => {
    const catalog = [...GENERATORS, ...STREAM_GENERATORS, ...SOURCE_GENERATORS];
    expect(KNOWN_GENERATORS.toSorted()).toEqual(catalog.map((g) => g.key).toSorted());
    const fields = catalog.map((generator) =>
      newField({
        name: generator.key.replaceAll(".", "_"),
        type: generator.type,
        generator: generator.key,
      }),
    );
    const [record] = generateRecords(fields, 1);
    for (const field of fields) expect(record).toHaveProperty([field.name]);
  });

  it("follows the rules of each field", () => {
    const records = generateRecords(
      [
        newField({ name: "price", type: "NUMBER", generator: "commerce.price", args: [5, 6, 0] }),
        newField({ name: "status", generator: "oneOf", args: ["a", "b"] }),
        newField({ name: "code", generator: "string.numeric", args: [1], unique: true }),
        newField({
          name: "tags",
          type: "ARRAY",
          args: [2, 2],
          items: newField({ generator: "word.noun" }),
        }),
        newField({
          name: "place",
          type: "OBJECT",
          fields: [newField({ name: "city", generator: "fixed", value: "León" })],
        }),
      ],
      12,
    );
    for (const record of records) {
      expect([5, 6]).toContain(record.price);
      expect(["a", "b"]).toContain(record.status);
      expect(record.tags).toHaveLength(2);
      expect(record.place).toEqual({ city: "León" });
    }
    expect(new Set(records.map((record) => record.code)).size).toBe(12);
  });
});
