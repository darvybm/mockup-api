import { describe, expect, it } from "vitest";

import { newField } from "@/features/resources/resource-fields";

import {
  brokenLinks,
  countPinned,
  linksOf,
  pinValue,
  renamedIn,
  renameLinks,
  sentAs,
  tidyPinned,
  unlinkAll,
  unpinValue,
} from "./source-links";
import { fromStateTemplate, toStateTemplate } from "./state-template";
import {
  DEFAULT_EMITTER,
  emitterProblems,
  newStateValue,
  startOf,
  stateSeries,
  type StreamEmitter,
} from "./stream-emitter";

const emitter: StreamEmitter = {
  ...DEFAULT_EMITTER,
  enabled: true,
  idPrefix: "panel-",
  traits: [newField({ name: "zone" })],
  state: [{ ...newStateValue([]), name: "power", unit: "W", floor: 0, ceiling: 400 }],
};
const fields = [
  newField({ name: "panelId", generator: "source.id" }),
  newField({ name: "zone", generator: "source.trait", args: ["zone"] }),
  newField({
    name: "reading",
    type: "OBJECT",
    fields: [
      newField({ name: "watts", type: "NUMBER", generator: "source.state", args: ["power"] }),
    ],
  }),
];

describe("source links", () => {
  it("offers nothing while sources are off", () => {
    expect(linksOf({ ...emitter, enabled: false })).toEqual([]);
    expect(linksOf(emitter).map((link) => link.name)).toEqual([null, "zone", "power"]);
  });

  it("finds links to what the source no longer has, at any depth", () => {
    expect(brokenLinks(fields, emitter)).toEqual([]);
    expect(brokenLinks(fields, { ...emitter, state: [] })).toEqual(["watts"]);
    expect(brokenLinks(fields, { ...emitter, enabled: false })).toEqual([
      "panelId",
      "zone",
      "watts",
    ]);
  });

  it("follows a rename and tells where each thing is sent", () => {
    const renamed = renameLinks(fields, "state", "power", "output");
    expect(
      brokenLinks(renamed, { ...emitter, state: [{ ...emitter.state[0]!, name: "output" }] }),
    ).toEqual([]);
    expect(sentAs(fields).get("state:power")).toEqual(["reading.watts"]);
    expect(renamedIn([{ name: "a" }, { name: "b" }], [{ name: "a" }, { name: "c" }])).toEqual({
      from: "b",
      to: "c",
    });
    expect(renamedIn([{ name: "a" }], [])).toBeNull();
  });

  it("lets fields make their own values when sources are turned off", () => {
    expect(unlinkAll(fields).some((field) => field.generator?.startsWith("source."))).toBe(false);
  });
});

describe("state template", () => {
  it("writes and reads the same state", () => {
    const text = toStateTemplate(emitter.state);
    expect(text).toContain('"power": { "change": "wave", "min": 0, "max": 400');
    expect(text).not.toContain("start");
    const parsed = fromStateTemplate(text);
    expect(parsed.ok && parsed.state).toEqual(emitter.state);
  });

  it("keeps a start of its own, inside the range", () => {
    const own = { ...emitter.state[0]!, startMin: 100, startMax: 200 };
    const parsed = fromStateTemplate(toStateTemplate([own]));
    expect(parsed.ok && parsed.state).toEqual([own]);
    const outside = fromStateTemplate(
      '{ "power": { "change": "up", "min": 0, "max": 10, "start": 20 } }',
    );
    expect(outside.ok).toBe(false);
  });

  it("tells what is wrong, key by key", () => {
    const parsed = fromStateTemplate(
      '{ "power": { "change": "spin", "max": 1, "start": "x", "every": 1.5 } }',
    );
    const issues = parsed.ok ? [] : parsed.issues;
    expect(issues.map((issue) => issue.detail)).toEqual(["change", "range", "start", "whole"]);
    expect(fromStateTemplate("[").ok).toBe(false);
  });
});

/** The problems of the first live value, changed as given. */
const problemsOf = (patch: Partial<StreamEmitter["state"][number]>) =>
  emitterProblems({ ...emitter, state: [{ ...emitter.state[0]!, ...patch }] }, 1).state[0] ??
  new Set();

describe("live values and values set by hand", () => {
  const power = emitter.state[0]!;

  it("starts anywhere in the range, or where it was set by hand", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const start = startOf(power, seed);
      expect(start).toBeGreaterThanOrEqual(0);
      expect(start).toBeLessThanOrEqual(400);
    }
    expect(startOf(power, 1, 250)).toBe(250);
    expect(stateSeries(power, 1, 250)[0]).not.toBe(stateSeries(power, 1)[0]);
  });

  it("asks for a range, and a start inside it", () => {
    expect(problemsOf({}).size).toBe(0);
    expect(problemsOf({ floor: 10, ceiling: 5 }).has("range")).toBe(true);
    expect(problemsOf({ startMin: 500, startMax: 600 }).has("start")).toBe(true);
  });

  it("sets and clears values by hand, and counts only the sources there are", () => {
    const pinned = pinValue(pinValue({}, 3, "zone", "Norte"), 50, "power", 10);
    expect(countPinned({ pinned }, 40)).toBe(1);
    expect(unpinValue(pinned, 3, "zone")).toEqual({ "50": { power: 10 } });
  });

  it("follows a rename and forgets what is gone", () => {
    const before = { ...emitter, pinned: { "3": { zone: "Norte", power: 10 } } };
    const renamed = tidyPinned(before, {
      ...before,
      state: [{ ...power, name: "output" }],
    });
    expect(renamed.pinned).toEqual({ "3": { zone: "Norte", output: 10 } });
    expect(tidyPinned(before, { ...before, traits: [] }).pinned).toEqual({ "3": { power: 10 } });
  });
});
