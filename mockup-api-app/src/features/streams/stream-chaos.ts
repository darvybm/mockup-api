import type { Schemas } from "@/lib/api/client";

export type StreamChaos = Schemas["StreamChaos"];
export type ChaosKind = Schemas["StreamChaosKind"];

/** Problems with the data itself, then with the connection. */
export const DATA_KINDS = [
  "DUPLICATES",
  "OUT_OF_ORDER",
  "MISSING_FIELDS",
  "WRONG_TYPES",
  "BROKEN_JSON",
] as const satisfies readonly ChaosKind[];
export const CHAOS_KINDS: readonly ChaosKind[] = [...DATA_KINDS, "DISCONNECTS"];

export const MAX_DELAY_SECONDS = 300;
export const MAX_DISCONNECT_EVERY_MINUTES = 1440;
export const MAX_DISCONNECT_SECONDS = 600;

/** No chaos, with settings ready for when a kind is turned on. */
export const NO_CHAOS: StreamChaos = {
  active: [],
  duplicatePercent: 2,
  outOfOrderPercent: 5,
  maxDelaySeconds: 10,
  missingPercent: 1,
  wrongTypePercent: 1,
  brokenJsonPercent: 1,
  disconnectEveryMinutes: 30,
  disconnectSeconds: 15,
};

/** The percentage a data kind applies to. */
export const PERCENT_OF = {
  DUPLICATES: "duplicatePercent",
  OUT_OF_ORDER: "outOfOrderPercent",
  MISSING_FIELDS: "missingPercent",
  WRONG_TYPES: "wrongTypePercent",
  BROKEN_JSON: "brokenJsonPercent",
} as const satisfies Record<(typeof DATA_KINDS)[number], keyof StreamChaos>;

export type ChaosProblem =
  | (typeof PERCENT_OF)[keyof typeof PERCENT_OF]
  | "maxDelaySeconds"
  | "disconnectEveryMinutes"
  | "disconnectSeconds";

const within = (value: number, min: number, max: number) =>
  Number.isInteger(value) && value >= min && value <= max;

/** What is wrong with the kinds turned on, setting by setting. */
export function chaosProblems(chaos: StreamChaos) {
  const problems = new Set<ChaosProblem>();
  for (const kind of DATA_KINDS) {
    const key = PERCENT_OF[kind];
    if (chaos.active.includes(kind) && !within(chaos[key], 1, 100)) problems.add(key);
  }
  if (
    chaos.active.includes("OUT_OF_ORDER") &&
    !within(chaos.maxDelaySeconds, 1, MAX_DELAY_SECONDS)
  ) {
    problems.add("maxDelaySeconds");
  }
  if (chaos.active.includes("DISCONNECTS")) {
    if (!within(chaos.disconnectEveryMinutes, 1, MAX_DISCONNECT_EVERY_MINUTES)) {
      problems.add("disconnectEveryMinutes");
    }
    if (!within(chaos.disconnectSeconds, 1, MAX_DISCONNECT_SECONDS)) {
      problems.add("disconnectSeconds");
    }
  }
  return problems;
}

/** The share of events that arrive altered, at most 100: each kind on its own share. */
export function alteredPercent(chaos: StreamChaos) {
  const intact = DATA_KINDS.filter((kind) => chaos.active.includes(kind)).reduce(
    (share, kind) => share * (1 - Math.min(Math.max(chaos[PERCENT_OF[kind]], 0), 100) / 100),
    1,
  );
  return Math.round((1 - intact) * 1000) / 10;
}

/** One line of the example: an event as it arrives, or the connection dropping. */
export type ExampleLine =
  | { kind: "event"; seq: number; body: string; chaos: ChaosKind | null; detail?: string }
  | { kind: "drop"; seconds: number };

const json = (body: Record<string, unknown>) => JSON.stringify(body);

/** A field whose value can be shown as the wrong type: the first number, or the first value. */
const pickField = (sample: Record<string, unknown>) =>
  Object.keys(sample).find((key) => typeof sample[key] === "number") ?? Object.keys(sample)[0];

/**
 * A short run of events with one example of each kind turned on, in the order they would reach
 * a client. It shows what each kind looks like, not how often it happens.
 */
export function exampleRun(sample: Record<string, unknown>, chaos: StreamChaos): ExampleLine[] {
  const on = (kind: ChaosKind) => chaos.active.includes(kind);
  const field = pickField(sample);
  const event = (seq: number, fault: ChaosKind | null = null, detail?: string): ExampleLine => ({
    kind: "event",
    seq,
    body: json(sample),
    chaos: fault,
    ...(detail !== undefined && { detail }),
  });
  const lines: ExampleLine[] = [event(41)];
  if (on("DUPLICATES")) lines.push(event(41, "DUPLICATES"));
  if (on("OUT_OF_ORDER")) lines.push(event(43), event(42, "OUT_OF_ORDER"));
  else lines.push(event(42), event(43));
  if (on("MISSING_FIELDS") && field) {
    const { [field]: _missing, ...rest } = sample;
    lines.push({
      kind: "event",
      seq: 44,
      body: json(rest),
      chaos: "MISSING_FIELDS",
      detail: field,
    });
  } else {
    lines.push(event(44));
  }
  if (on("WRONG_TYPES") && field) {
    const value = sample[field];
    const wrong = typeof value === "number" ? String(value) : 0;
    lines.push({
      kind: "event",
      seq: 45,
      body: json({ ...sample, [field]: wrong }),
      chaos: "WRONG_TYPES",
      detail: field,
    });
  } else {
    lines.push(event(45));
  }
  if (on("DISCONNECTS")) lines.push({ kind: "drop", seconds: chaos.disconnectSeconds });
  if (on("BROKEN_JSON")) {
    const text = json(sample);
    lines.push({
      kind: "event",
      seq: 46,
      body: text.slice(0, Math.max(8, Math.floor(text.length * 0.6))),
      chaos: "BROKEN_JSON",
    });
  } else {
    lines.push(event(46));
  }
  lines.push(event(47));
  return lines;
}
