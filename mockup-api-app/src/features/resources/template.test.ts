import { describe, expect, it } from "vitest";

import { newField, type ResourceField } from "./resource-fields";
import { fromTemplate, locate, parseArgs, toTemplate } from "./template";

const FIELDS: ResourceField[] = [
  newField({ name: "id", type: "UUID" }),
  newField({ name: "price", type: "NUMBER", generator: "commerce.price", args: [5, 60, 2] }),
  newField({ name: "status", generator: "oneOf", args: ["draft", "en revisión"] }),
  newField({ name: "trainerId", type: "INTEGER", references: "/trainers" }),
  newField({ name: "nickname", generator: "internet.username", required: false, unique: true }),
  newField({ name: "code", generator: "helpers.fromRegExp", args: ["[A-Z]{3}-[0-9]{2,4}"] }),
  newField({
    name: "tags",
    type: "ARRAY",
    args: [1, 3],
    items: newField({ generator: "word.noun" }),
  }),
  newField({
    name: "publisher",
    type: "OBJECT",
    fields: [newField({ name: "name", generator: "company.name" })],
  }),
  newField({ name: "formats", type: "ARRAY", generator: "fixed", value: ["tapa dura", "ebook"] }),
  newField({ name: "currency", generator: "fixed", value: "$MXN" }),
];

describe("object template", () => {
  it("writes fields as a template", () => {
    expect(JSON.parse(toTemplate(FIELDS))).toEqual({
      id: "$uuid",
      price: "$commerce.price(5, 60, 2)",
      status: "$oneOf(draft, en revisión)",
      trainerId: "$ref(/trainers)",
      "nickname?": "$internet.username|unique",
      code: "$helpers.fromRegExp('[A-Z]{3}-[0-9]{2,4}')",
      tags: ["$word.noun", 1, 3],
      publisher: { name: "$company.name" },
      formats: ["tapa dura", "ebook"],
      currency: "$$MXN",
    });
  });

  it("keeps lists of plain values on one line", () => {
    expect(toTemplate(FIELDS)).toContain('"tags": ["$word.noun", 1, 3]');
    expect(toTemplate(FIELDS)).toContain('"formats": ["tapa dura", "ebook"]');
  });

  it("reads back what it writes", () => {
    const result = fromTemplate(toTemplate(FIELDS), { idField: "id", previous: FIELDS });
    expect(result).toEqual({ ok: true, fields: FIELDS });
  });

  it("splits arguments outside quotes", () => {
    expect(parseArgs("5, , 'a, b', \"c\", true")).toEqual([5, null, "a, b", "c", true]);
  });

  it("points at what is wrong", () => {
    const text = '{\n  "id": "$uuid",\n  "price": "$commerce.prize(1)",\n  "9x": 1\n}';
    const result = fromTemplate(text, { idField: "id" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.code)).toEqual(["unknown", "name"]);
    expect(locate(text, result.issues[0]?.path ?? [])).toBe(text.indexOf('"price"'));
  });

  it("allows three levels of fields", () => {
    const three = '{ "id": "$uuid", "a": { "b": { "c": "$string" } } }';
    expect(fromTemplate(three, { idField: "id" }).ok).toBe(true);
    const four = '{ "id": "$uuid", "a": { "b": { "c": { "d": "$string" } } } }';
    const result = fromTemplate(four, { idField: "id" });
    expect(result.ok || result.issues[0]?.code).toBe("depth");
  });

  it("needs the id field, as a uuid or an integer", () => {
    const missing = fromTemplate('{ "name": "$string" }', { idField: "id" });
    expect(missing.ok || missing.issues[0]?.code).toBe("idMissing");
    const wrong = fromTemplate('{ "id": "$date" }', { idField: "id" });
    expect(wrong.ok || wrong.issues[0]?.code).toBe("idType");
  });
});
