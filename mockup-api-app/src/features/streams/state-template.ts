import type { TemplateIssue } from "@/features/resources/template";

import {
  newStateValue,
  STATE_CHANGES,
  startsOwn,
  type StateChange,
  type StateValue,
} from "./stream-emitter";

/** How each way of changing is written in the template. */
const WORD_OF: Record<StateChange, string> = {
  STEADY: "steady",
  WAVE: "wave",
  DRIFT: "drift",
  DOWN: "down",
  UP: "up",
  CYCLE: "cycle",
};
const CHANGE_OF = new Map(STATE_CHANGES.map((change) => [WORD_OF[change], change]));

/** What a state template can say about a value, and nothing else. */
const KEYS = new Set(["change", "min", "max", "start", "amount", "every", "unit", "decimals"]);

/** A value as the template writes it: only what differs from what goes without saying. */
function entryOf(value: StateValue): Record<string, unknown> {
  return {
    change: WORD_OF[value.change],
    min: value.floor,
    max: value.ceiling,
    ...(startsOwn(value) && {
      start: value.startMin === value.startMax ? value.startMin : [value.startMin, value.startMax],
    }),
    ...(value.change !== "STEADY" && { amount: value.amount }),
    ...(value.change === "WAVE" && { every: value.periodMinutes }),
    ...(value.unit && { unit: value.unit }),
    ...(value.decimals !== 1 && { decimals: value.decimals }),
  };
}

/**
 * The live values written as a template: one key per value, with how it changes, its range,
 * where it starts when not anywhere in it, and by how much it moves.
 *
 *   "battery": { "change": "down", "min": 0, "max": 100, "start": [70, 100], "amount": 1 }
 */
export const toStateTemplate = (state: readonly StateValue[]) =>
  JSON.stringify(Object.fromEntries(state.map((value) => [value.name, entryOf(value)])), null, 2)
    // Each value and its start stay on one line.
    .replaceAll(
      /\[\n\s*([^[\]{}]*?)\n\s*\]/g,
      (_, items: string) => `[${items.split(/,\n\s*/).join(", ")}]`,
    )
    .replaceAll(
      /\{\n\s*([^{}]*?)\n\s*\}/g,
      (_, items: string) => `{ ${items.split(/,\n\s*/).join(", ")} }`,
    );

export type StateTemplateResult =
  { ok: true; state: StateValue[] } | { ok: false; issues: TemplateIssue[] };

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * The state a template describes. What it leaves out takes the values a new one has; what it
 * gets wrong is told key by key, as "state" issues whose detail names the problem.
 */
export function fromStateTemplate(text: string): StateTemplateResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      issues: [{ code: "syntax", path: [], detail: error instanceof Error ? error.message : "" }],
    };
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, issues: [{ code: "root", path: [] }] };
  }

  const issues: TemplateIssue[] = [];
  const problem = (path: string[], detail: string) => issues.push({ code: "state", path, detail });
  const state = Object.entries(parsed).map(([name, entry]): StateValue => {
    const value: StateValue = Object.assign(newStateValue([]), { name, change: "STEADY" });
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      problem([name], "entry");
      return value;
    }
    const fields = entry as Record<string, unknown>;
    for (const key of Object.keys(fields)) {
      if (!KEYS.has(key)) problem([name, key], "key");
    }

    const change = CHANGE_OF.get(String(fields.change ?? ""));
    if (change) value.change = change;
    else problem([name, "change"], "change");

    const { min, max } = fields;
    if (isNumber(min) && isNumber(max) && min < max) {
      value.floor = min;
      value.ceiling = max;
    } else {
      problem([name, isNumber(min) ? "max" : "min"], "range");
    }

    // Without a start, it starts anywhere in its range.
    const start = fields.start;
    value.startMin = null;
    value.startMax = null;
    if (isNumber(start)) {
      value.startMin = start;
      value.startMax = start;
    } else if (Array.isArray(start) && start.length === 2 && start.every(isNumber)) {
      value.startMin = start[0] as number;
      value.startMax = start[1] as number;
    } else if (start !== undefined) {
      problem([name, "start"], "start");
    }
    if (
      startsOwn(value) &&
      (value.startMin! > value.startMax! ||
        value.startMin! < value.floor ||
        value.startMax! > value.ceiling)
    ) {
      problem([name, "start"], "start");
    }

    const number = (key: string, set: (number: number) => void, whole = false) => {
      if (!(key in fields)) return;
      const raw = fields[key];
      if (isNumber(raw) && (!whole || Number.isInteger(raw))) set(raw);
      else problem([name, key], whole ? "whole" : "number");
    };
    number("amount", (amount) => (value.amount = amount));
    number("every", (every) => (value.periodMinutes = every), true);
    number("decimals", (decimals) => (value.decimals = decimals), true);
    if ("unit" in fields) {
      if (typeof fields.unit === "string") value.unit = fields.unit || null;
      else problem([name, "unit"], "unit");
    }
    return value;
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, state };
}
