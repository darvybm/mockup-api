import { hasFieldErrors } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";

import { seeded } from "./seeded";

export type StreamEmitter = Schemas["StreamEmitter"];
export type StateValue = Schemas["StreamStateValue"];
export type StateChange = Schemas["StreamStateChange"];

export const STATE_CHANGES = [
  "STEADY",
  "WAVE",
  "DRIFT",
  "DOWN",
  "UP",
  "CYCLE",
] as const satisfies readonly StateChange[];

/** Up to 1000 sources at once. */
export const MAX_SOURCES = 1000;
/** The preview of a source covers two hours, a point every two minutes. */
export const PREVIEW_MINUTES = 120;
export const PREVIEW_STEP_MINUTES = 2;

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PREFIX = /^[A-Za-z0-9_-]{0,24}$/;

/** A source as a new stream gets it: off, ready with one kind and nothing of its own yet. */
export const DEFAULT_EMITTER: StreamEmitter = {
  enabled: false,
  name: "Fuente",
  icon: null,
  idPrefix: "item-",
  traits: [],
  state: [],
  states: [],
  seed: 0,
  pinned: {},
};

/** A new state value: a number that swings a little. */
export function newStateValue(taken: readonly string[]): StateValue {
  let name = "value";
  for (let index = 2; taken.includes(name); index += 1) name = `value${index}`;
  return {
    name,
    startMin: null,
    startMax: null,
    change: "WAVE",
    amount: 10,
    periodMinutes: 30,
    floor: 0,
    ceiling: 100,
    decimals: 1,
    unit: null,
  };
}

/** The id of the source at a position, from 0: "therm-" and 6 give "therm-07". */
export const sourceId = (emitter: Pick<StreamEmitter, "idPrefix">, index: number) =>
  `${emitter.idPrefix}${String(index + 1).padStart(2, "0")}`;

export type HeaderProblem = "name" | "idPrefix" | "count";
export type StateProblem = "name" | "taken" | "start" | "amount" | "period" | "range";

/** What keeps a source from being saved: in its header, its traits, and each state value. */
export function emitterProblems(emitter: StreamEmitter, count: number) {
  // Sources not in use keep what was set, unchecked, for when they are turned on again.
  if (!emitter.enabled) {
    return { header: new Set<HeaderProblem>(), traits: false, state: [], any: false };
  }
  const header = new Set<HeaderProblem>();
  if (!emitter.name.trim()) header.add("name");
  if (!PREFIX.test(emitter.idPrefix)) header.add("idPrefix");
  if (!(Number.isInteger(count) && count >= 1 && count <= MAX_SOURCES)) header.add("count");

  const traitNames = new Set(emitter.traits.map((trait) => trait.name.trim()));
  const state = emitter.state.map((value, index) => {
    const problems = new Set<StateProblem>();
    const name = value.name.trim();
    if (!NAME.test(name)) problems.add("name");
    else if (
      traitNames.has(name) ||
      emitter.state.some((other, at) => at < index && other.name.trim() === name)
    ) {
      problems.add("taken");
    }
    if (!(Number.isFinite(value.floor) && Number.isFinite(value.ceiling))) problems.add("range");
    else if (value.floor >= value.ceiling) problems.add("range");
    if (startsOwn(value)) {
      const { startMin: min, startMax: max } = value;
      if (!(min <= max) || min < value.floor || max > value.ceiling) problems.add("start");
    } else if (value.startMin !== null || value.startMax !== null) {
      problems.add("start");
    }
    if (value.change !== "STEADY" && !(value.amount >= 0)) problems.add("amount");
    if (value.change === "WAVE" && !(value.periodMinutes >= 1)) problems.add("period");
    return problems;
  });

  return {
    header,
    traits: hasFieldErrors(emitter.traits),
    state,
    any: header.size > 0 || hasFieldErrors(emitter.traits) || state.some((set) => set.size > 0),
  };
}

/** Whether a live value starts between values of its own, rather than anywhere in its range. */
export const startsOwn = (
  value: StateValue,
): value is StateValue & { startMin: number; startMax: number } =>
  value.startMin !== null && value.startMax !== null;

/** The seed a source's draw comes from: its number and the stream's seed, spread far apart. */
export const sourceSeed = (index: number, seed: number) => (seed + 1) * 1_000_003 + index * 104_729;

/** What was set by hand for the source at a position, from 0. */
export const pinnedOf = (emitter: Pick<StreamEmitter, "pinned">, index: number) =>
  emitter.pinned[String(index + 1)] ?? {};

const round = (value: number, decimals: number) => {
  const factor = 10 ** Math.max(0, Math.min(decimals, 6));
  return Math.round(value * factor) / factor;
};

/**
 * Where a live value starts for a source: set by hand, or drawn between its own start values or
 * anywhere in its range.
 */
export function startOf(value: StateValue, seed: number, pinned?: unknown): number {
  if (typeof pinned === "number" && Number.isFinite(pinned)) return pinned;
  const random = seeded(seed * 7919 + value.name.length * 31);
  const min = startsOwn(value) ? value.startMin : value.floor;
  const max = startsOwn(value) ? value.startMax : value.ceiling;
  return round(min + random() * (max - min), value.decimals);
}

/**
 * How a live value moves for one source over the preview's two hours. The seed picks where the
 * source starts and its noise, so the same source always tells the same story; a start set by
 * hand wins over the drawn one.
 */
export function stateSeries(value: StateValue, seed: number, pinned?: unknown): number[] {
  const random = seeded(seed * 7919 + value.name.length * 31 + 17);
  const start = startOf(value, seed, pinned);
  const phase = random() * Math.PI * 2;
  const clamp = (next: number) => Math.min(value.ceiling, Math.max(value.floor, next));
  const points = PREVIEW_MINUTES / PREVIEW_STEP_MINUTES + 1;
  let level = start;
  return Array.from({ length: points }, (_, index) => {
    const minutes = index * PREVIEW_STEP_MINUTES;
    const hours = minutes / 60;
    switch (value.change) {
      case "WAVE":
        level =
          start +
          value.amount *
            Math.sin((minutes / Math.max(value.periodMinutes, 1)) * Math.PI * 2 + phase);
        break;
      case "DRIFT":
        if (index > 0) level += (random() - 0.5) * 2 * value.amount * PREVIEW_STEP_MINUTES;
        break;
      case "DOWN":
        level = start - value.amount * hours;
        break;
      case "UP":
        level = start + value.amount * hours;
        break;
      case "CYCLE": {
        const floor = value.floor;
        const span = Math.max(value.ceiling - floor, 1e-9);
        level = floor + ((((start - floor + value.amount * hours) % span) + span) % span);
        break;
      }
      default:
        level = start;
    }
    level = clamp(level);
    return round(level, value.decimals);
  });
}
