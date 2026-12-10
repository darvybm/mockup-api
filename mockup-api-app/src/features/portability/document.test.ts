import { describe, expect, it } from "vitest";

import { recordsRanges } from "./document";

const folded = (text: string) =>
  recordsRanges(text).map(({ from, to }) => text.slice(0, from) + "…" + text.slice(to));

describe("recordsRanges", () => {
  it("folds a JSON list of records, keeping its brackets", () => {
    const text = '{\n  "records": [\n    { "id": 1 },\n    { "id": 2 }\n  ],\n  "next": 1\n}\n';
    expect(folded(text)).toEqual(['{\n  "records": […],\n  "next": 1\n}\n']);
  });

  it("folds a YAML list of records up to the next key", () => {
    const text = "spec:\n  name: A\nrecords:\n  - id: 1\n    name: x\n  - id: 2\nnext: 1\n";
    expect(folded(text)).toEqual(["spec:\n  name: A\nrecords:…\nnext: 1\n"]);
  });

  it("folds YAML items written at the key's indentation", () => {
    const text = "records:\n- id: 1\n- id: 2\nnext: 1\n";
    expect(folded(text)).toEqual(["records:…\nnext: 1\n"]);
  });

  it("counts the records it folds", () => {
    const text = "records:\n  - id: 1\n    tags:\n      - a\n  - id: 2\n";
    expect(recordsRanges(text).map((range) => range.count)).toEqual([2]);
    const json =
      '{\n  "records": [\n    {\n      "id": 1\n    },\n    {\n      "id": 2\n    }\n  ]\n}\n';
    expect(recordsRanges(json).map((range) => range.count)).toEqual([2]);
  });

  it("leaves documents without records alone", () => {
    expect(recordsRanges('{\n  "name": "A"\n}\n')).toEqual([]);
  });
});
