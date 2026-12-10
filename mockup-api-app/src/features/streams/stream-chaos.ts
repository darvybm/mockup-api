import type { Schemas } from "@/lib/api/client";

export type StreamChaos = Schemas["StreamChaos"];
export type ChaosKind = Schemas["StreamChaosKind"];
export type RejectStatus = StreamChaos["rejectStatus"];

/** Problems with the data itself. */
export const DATA_KINDS = [
  "DUPLICATES",
  "OUT_OF_ORDER",
  "MISSING_FIELDS",
  "WRONG_TYPES",
  "BROKEN_JSON",
  "SPLIT_MESSAGES",
  "SCHEMA_DRIFT",
] as const satisfies readonly ChaosKind[];
/** Problems once connected. */
export const CONNECTION_KINDS = [
  "DISCONNECTS",
  "MASS_DISCONNECT",
  "SLOW_CONSUMER",
  "TOKEN_EXPIRY",
] as const satisfies readonly ChaosKind[];
/** Problems when connecting. */
export const CONNECT_KINDS = [
  "REJECT_CONNECTIONS",
  "SLOW_HANDSHAKE",
] as const satisfies readonly ChaosKind[];
export const CHAOS_KINDS: readonly ChaosKind[] = [
  ...DATA_KINDS,
  ...CONNECTION_KINDS,
  ...CONNECT_KINDS,
];
export const REJECT_STATUSES = [401, 429, 503] as const satisfies readonly RejectStatus[];

/** No chaos, with settings ready for when a kind is turned on. */
export const NO_CHAOS: StreamChaos = {
  active: [],
  duplicatePercent: 2,
  outOfOrderPercent: 5,
  maxDelaySeconds: 10,
  missingPercent: 1,
  wrongTypePercent: 1,
  brokenJsonPercent: 1,
  splitPercent: 5,
  driftEveryMinutes: 60,
  disconnectEveryMinutes: 30,
  disconnectSeconds: 15,
  massEveryMinutes: 120,
  stallEveryMinutes: 10,
  stallSeconds: 20,
  tokenMinutes: 15,
  rejectPercent: 10,
  rejectStatus: 503,
  handshakeSeconds: 3,
};

/** A number a kind is set with. */
export type ChaosSetting = Exclude<keyof StreamChaos, "active" | "rejectStatus">;
export type SettingLabel =
  "share" | "connections" | "maxDelay" | "every" | "lasts" | "holds" | "after";

export interface SettingSpec {
  key: ChaosSetting;
  label: SettingLabel;
  unit: "%" | "s" | "min";
  min: number;
  max: number;
}

const percent = (key: ChaosSetting): SettingSpec => ({
  key,
  label: "share",
  unit: "%",
  min: 1,
  max: 100,
});
const minutes = (key: ChaosSetting, label: SettingLabel = "every"): SettingSpec => ({
  key,
  label,
  unit: "min",
  min: 1,
  max: 1440,
});
const seconds = (key: ChaosSetting, label: SettingLabel, max: number): SettingSpec => ({
  key,
  label,
  unit: "s",
  min: 1,
  max,
});

/** The numbers each kind is set with, in the order they are read. */
export const SETTINGS_OF: Record<ChaosKind, readonly SettingSpec[]> = {
  DUPLICATES: [percent("duplicatePercent")],
  OUT_OF_ORDER: [percent("outOfOrderPercent"), seconds("maxDelaySeconds", "maxDelay", 300)],
  MISSING_FIELDS: [percent("missingPercent")],
  WRONG_TYPES: [percent("wrongTypePercent")],
  BROKEN_JSON: [percent("brokenJsonPercent")],
  SPLIT_MESSAGES: [percent("splitPercent")],
  SCHEMA_DRIFT: [minutes("driftEveryMinutes")],
  DISCONNECTS: [minutes("disconnectEveryMinutes"), seconds("disconnectSeconds", "lasts", 600)],
  MASS_DISCONNECT: [minutes("massEveryMinutes")],
  SLOW_CONSUMER: [minutes("stallEveryMinutes"), seconds("stallSeconds", "holds", 300)],
  TOKEN_EXPIRY: [minutes("tokenMinutes", "after")],
  REJECT_CONNECTIONS: [{ ...percent("rejectPercent"), label: "connections" }],
  SLOW_HANDSHAKE: [seconds("handshakeSeconds", "after", 60)],
};

/** Kinds that alter a share of the events, with that share. */
const SHARE_OF = {
  DUPLICATES: "duplicatePercent",
  OUT_OF_ORDER: "outOfOrderPercent",
  MISSING_FIELDS: "missingPercent",
  WRONG_TYPES: "wrongTypePercent",
  BROKEN_JSON: "brokenJsonPercent",
  SPLIT_MESSAGES: "splitPercent",
} as const satisfies Partial<Record<ChaosKind, ChaosSetting>>;

const within = (value: number, spec: SettingSpec) =>
  Number.isInteger(value) && value >= spec.min && value <= spec.max;

/** What is wrong with the kinds turned on, setting by setting. */
export function chaosProblems(chaos: StreamChaos) {
  const problems = new Set<ChaosSetting | "rejectStatus">();
  for (const kind of chaos.active) {
    for (const spec of SETTINGS_OF[kind]) {
      if (!within(chaos[spec.key], spec)) problems.add(spec.key);
    }
  }
  if (
    chaos.active.includes("REJECT_CONNECTIONS") &&
    !REJECT_STATUSES.some((status) => status === chaos.rejectStatus)
  ) {
    problems.add("rejectStatus");
  }
  return problems;
}

/** The share of events that arrive altered, at most 100: each kind on its own share. */
export function alteredPercent(chaos: StreamChaos) {
  const intact = Object.entries(SHARE_OF)
    .filter(([kind]) => chaos.active.some((active) => active === kind))
    .reduce((share, [, key]) => share * (1 - Math.min(Math.max(chaos[key], 0), 100) / 100), 1);
  return Math.round((1 - intact) * 1000) / 10;
}

/** Things that happen to the connection, told as a line between events. */
export type NoteKind =
  | "SLOW_HANDSHAKE"
  | "REJECT_CONNECTIONS"
  | "SLOW_CONSUMER"
  | "DISCONNECTS"
  | "TOKEN_EXPIRY"
  | "MASS_DISCONNECT";

/** One line of the example: an event as it arrives, or something that happens to the connection. */
export type ExampleLine =
  | {
      kind: "event";
      seq: number;
      /** The event as sent; split events come in more than one part. */
      parts: string[];
      chaos: ChaosKind | null;
      detail?: string;
    }
  | {
      kind: "note";
      note: NoteKind;
      tone: "danger" | "warning" | "neutral";
      values: Record<string, number>;
    };

const json = (body: Record<string, unknown>) => JSON.stringify(body);

/** A field whose value can be shown as the wrong type: the first number, or the first value. */
const pickField = (sample: Record<string, unknown>) =>
  Object.keys(sample).find((key) => typeof sample[key] === "number") ?? Object.keys(sample)[0];

/** The field a schema change adds in the example. */
export const DRIFT_FIELD = "extra";

/**
 * A short run of events with one example of each kind turned on, in the order they would reach
 * a client. It shows what each kind looks like, not how often it happens.
 */
export function exampleRun(sample: Record<string, unknown>, chaos: StreamChaos): ExampleLine[] {
  const on = (kind: ChaosKind) => chaos.active.includes(kind);
  const field = pickField(sample);
  const text = json(sample);
  let seq = 40;
  const lines: ExampleLine[] = [];
  const event = (fault: ChaosKind | null = null, body = text, detail?: string, again = false) => {
    if (!again) seq += 1;
    lines.push({
      kind: "event",
      seq,
      parts: [body],
      chaos: fault,
      ...(detail !== undefined && { detail }),
    });
  };
  const note = (kind: NoteKind, tone: "danger" | "warning" | "neutral", values = {}) =>
    lines.push({ kind: "note", note: kind, tone, values });

  if (on("REJECT_CONNECTIONS")) {
    note("REJECT_CONNECTIONS", "danger", {
      percent: chaos.rejectPercent,
      status: chaos.rejectStatus,
    });
  }
  if (on("SLOW_HANDSHAKE")) note("SLOW_HANDSHAKE", "neutral", { seconds: chaos.handshakeSeconds });

  event();
  if (on("DUPLICATES")) event("DUPLICATES", text, undefined, true);
  if (on("OUT_OF_ORDER")) {
    seq += 2;
    lines.push({ kind: "event", seq, parts: [text], chaos: null });
    lines.push({ kind: "event", seq: seq - 1, parts: [text], chaos: "OUT_OF_ORDER" });
  } else {
    event();
    event();
  }
  if (on("MISSING_FIELDS") && field) {
    const { [field]: _missing, ...rest } = sample;
    event("MISSING_FIELDS", json(rest), field);
  }
  if (on("WRONG_TYPES") && field) {
    const value = sample[field];
    event(
      "WRONG_TYPES",
      json({ ...sample, [field]: typeof value === "number" ? String(value) : 0 }),
      field,
    );
  }
  if (on("SCHEMA_DRIFT"))
    event("SCHEMA_DRIFT", json({ ...sample, [DRIFT_FIELD]: "v2" }), DRIFT_FIELD);
  if (on("SPLIT_MESSAGES")) {
    seq += 1;
    const cut = Math.max(6, Math.floor(text.length / 2));
    lines.push({
      kind: "event",
      seq,
      parts: [text.slice(0, cut), text.slice(cut)],
      chaos: "SPLIT_MESSAGES",
    });
  }
  if (on("SLOW_CONSUMER")) {
    note("SLOW_CONSUMER", "warning", { seconds: chaos.stallSeconds });
    event("SLOW_CONSUMER");
    event("SLOW_CONSUMER", text, undefined);
  }
  if (on("DISCONNECTS")) note("DISCONNECTS", "danger", { seconds: chaos.disconnectSeconds });
  if (on("BROKEN_JSON")) {
    event("BROKEN_JSON", text.slice(0, Math.max(8, Math.floor(text.length * 0.6))));
  }
  event();
  if (on("TOKEN_EXPIRY")) note("TOKEN_EXPIRY", "danger", { minutes: chaos.tokenMinutes });
  if (on("MASS_DISCONNECT")) note("MASS_DISCONNECT", "danger", {});
  return lines;
}
