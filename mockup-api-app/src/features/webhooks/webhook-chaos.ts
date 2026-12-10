import type { Schemas } from "@/lib/api/client";

export type WebhookChaos = Schemas["WebhookChaos"];
export type WebhookChaosKind = Schemas["WebhookChaosKind"];

/** What arrives wrong: the body or its signature. */
export const CONTENT_KINDS = [
  "INVALID_SIGNATURE",
  "BROKEN_JSON",
  "MISSING_FIELDS",
] as const satisfies readonly WebhookChaosKind[];
/** How deliveries arrive: twice, late, out of order or all at once. */
export const DELIVERY_KINDS = [
  "DUPLICATES",
  "OUT_OF_ORDER",
  "DELAY",
  "BURST",
] as const satisfies readonly WebhookChaosKind[];

export type ChaosSetting = Exclude<keyof WebhookChaos, "active">;

export interface SettingSpec {
  key: ChaosSetting;
  label: "share" | "extraWait" | "together";
  unit?: "%" | "s";
  /** What the field shows per unit saved: seconds for a value kept in ms. */
  scale: number;
  min: number;
  max: number;
}

const percent = (key: ChaosSetting): SettingSpec => ({
  key,
  label: "share",
  unit: "%",
  scale: 1,
  min: 1,
  max: 100,
});

/** The settings of each kind, in the order they show. */
export const SETTINGS_OF: Record<WebhookChaosKind, SettingSpec[]> = {
  INVALID_SIGNATURE: [percent("invalidSignaturePercent")],
  BROKEN_JSON: [percent("brokenJsonPercent")],
  MISSING_FIELDS: [percent("missingFieldsPercent")],
  DUPLICATES: [percent("duplicatePercent")],
  OUT_OF_ORDER: [percent("outOfOrderPercent")],
  DELAY: [
    percent("delayPercent"),
    { key: "delayMs", label: "extraWait", unit: "s", scale: 1000, min: 1, max: 300 },
  ],
  BURST: [{ key: "burstSize", label: "together", scale: 1, min: 2, max: 100 }],
};

/** The share of a kind's deliveries, for the kinds set by one. */
const SHARE_OF: Partial<Record<WebhookChaosKind, ChaosSetting>> = {
  INVALID_SIGNATURE: "invalidSignaturePercent",
  BROKEN_JSON: "brokenJsonPercent",
  MISSING_FIELDS: "missingFieldsPercent",
  DUPLICATES: "duplicatePercent",
  OUT_OF_ORDER: "outOfOrderPercent",
  DELAY: "delayPercent",
};

/** Settings out of range, among the kinds turned on. */
export function chaosProblems(chaos: WebhookChaos): Set<ChaosSetting> {
  const problems = new Set<ChaosSetting>();
  for (const kind of chaos.active) {
    for (const spec of SETTINGS_OF[kind]) {
      const value = chaos[spec.key] / spec.scale;
      if (!Number.isFinite(value) || value < spec.min || value > spec.max) problems.add(spec.key);
    }
  }
  return problems;
}

/** Share of deliveries that arrive touched by some chaos, the kinds being independent. */
export function alteredPercent(chaos: WebhookChaos): number {
  let clean = 1;
  for (const kind of chaos.active) {
    const key = SHARE_OF[kind];
    if (key) clean *= 1 - Math.min(100, Math.max(0, chaos[key])) / 100;
  }
  return Math.round((1 - clean) * 1000) / 10;
}

export type RunLine =
  | { kind: "note"; burst: number }
  | {
      kind: "delivery";
      seq: number;
      chaos: WebhookChaosKind | null;
      /** What the app sees of it: the start of the body, or the header that fails. */
      detail: string;
    };

/**
 * A short run of deliveries with one example of each kind turned on, in the order the app would
 * get them: a late one, one before its turn, one twice, one with a broken body…
 */
export function exampleRun(chaos: WebhookChaos, type: string): RunLine[] {
  const on = (kind: WebhookChaosKind) => chaos.active.includes(kind);
  const body = (seq: number) => `{"id":"evt_${String(seq).padStart(4, "0")}","type":"${type}"…`;
  const plain = (seq: number): RunLine => ({
    kind: "delivery",
    seq,
    chaos: null,
    detail: body(seq),
  });
  const lines: RunLine[] = [plain(1)];
  lines.push(
    on("INVALID_SIGNATURE")
      ? { kind: "delivery", seq: 2, chaos: "INVALID_SIGNATURE", detail: "v1=0000000000…" }
      : plain(2),
  );
  if (on("OUT_OF_ORDER")) {
    lines.push({ kind: "delivery", seq: 4, chaos: "OUT_OF_ORDER", detail: body(4) }, plain(3));
  } else {
    lines.push(plain(3), plain(4));
  }
  lines.push(
    on("BROKEN_JSON")
      ? {
          kind: "delivery",
          seq: 5,
          chaos: "BROKEN_JSON",
          detail: `{"id":"evt_0005","type":"${type.slice(0, 6)}`,
        }
      : plain(5),
  );
  if (on("DUPLICATES")) {
    lines.push({ kind: "delivery", seq: 5, chaos: "DUPLICATES", detail: body(5) });
  }
  lines.push(
    on("MISSING_FIELDS")
      ? { kind: "delivery", seq: 6, chaos: "MISSING_FIELDS", detail: `{"id":"evt_0006"}` }
      : plain(6),
  );
  if (on("BURST")) lines.push({ kind: "note", burst: chaos.burstSize });
  lines.push(
    on("DELAY") ? { kind: "delivery", seq: 7, chaos: "DELAY", detail: body(7) } : plain(7),
  );
  return lines;
}
