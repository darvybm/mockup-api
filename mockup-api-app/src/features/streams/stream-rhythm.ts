import type { Schemas } from "@/lib/api/client";

import { seeded } from "./seeded";

export type StreamRhythm = Schemas["StreamRhythm"];
export type RhythmMode = Schemas["StreamRhythmMode"];
export type RateScope = Schemas["StreamRateScope"];
export type StreamStop = Schemas["StreamStop"];
export type StopKind = StreamStop["kind"];
export const STOP_KINDS = ["EVENTS", "MINUTES"] as const satisfies readonly StopKind[];
/** The most a stop can wait: ten million events, or a day. */
export const MAX_STOP: Record<StopKind, number> = { EVENTS: 10_000_000, MINUTES: 1440 };
/** Where a stop starts when it is switched on. */
export const DEFAULT_STOP: Record<StopKind, number> = { EVENTS: 1000, MINUTES: 10 };
export const RATE_SCOPES = ["TOTAL", "PER_ENTITY"] as const satisfies readonly RateScope[];

export const RHYTHM_MODES = [
  "CONSTANT",
  "RANDOM",
  "BURSTS",
  "DAILY",
] as const satisfies readonly RhythmMode[];

/** Up to 1000 events a second. */
export const MAX_PER_MINUTE = 60_000;
export const MAX_BURST_SECONDS = 3600;
export const MAX_PEAK_FACTOR = 20;

/** A rhythm around a rate, steady until another mode is picked. */
export function defaultRhythm(eventsPerMinute: number): StreamRhythm {
  return {
    mode: "CONSTANT",
    scope: "TOTAL",
    minPerMinute: Math.max(1, Math.round(eventsPerMinute / 2)),
    maxPerMinute: Math.min(MAX_PER_MINUTE, eventsPerMinute * 2),
    burstEverySeconds: 60,
    burstSeconds: 10,
    burstPerMinute: Math.min(MAX_PER_MINUTE, eventsPerMinute * 5),
    peakHour: 13,
    peakFactor: 3,
    stop: null,
  };
}

export type RhythmProblem =
  | "rate"
  | "minPerMinute"
  | "maxPerMinute"
  | "range"
  | "burstEverySeconds"
  | "burstSeconds"
  | "burstPerMinute"
  | "peakFactor"
  | "stop"
  | "total";

const isRate = (value: number) => Number.isInteger(value) && value >= 1 && value <= MAX_PER_MINUTE;

/** How many times each rate counts: once, or once per entity. */
export const rateFactor = (rhythm: Pick<StreamRhythm, "scope">, entityCount: number) =>
  rhythm.scope === "PER_ENTITY" ? Math.max(entityCount, 1) : 1;

/** The whole stream's base rate, whichever way its rates are read. */
export const totalPerMinute = (
  eventsPerMinute: number,
  rhythm: Pick<StreamRhythm, "scope">,
  entityCount: number,
) => eventsPerMinute * rateFactor(rhythm, entityCount);

/** The fastest the stream sends in its mode, before counting entities. */
function fastest(eventsPerMinute: number, rhythm: StreamRhythm) {
  switch (rhythm.mode) {
    case "RANDOM":
      return rhythm.maxPerMinute;
    case "BURSTS":
      return Math.max(eventsPerMinute, rhythm.burstPerMinute);
    case "DAILY":
      return eventsPerMinute * rhythm.peakFactor;
    default:
      return eventsPerMinute;
  }
}

/**
 * What is wrong with a rhythm, field by field; only the mode in use is checked. Per entity, the
 * whole stream at its fastest must also stay within the limit.
 */
export function rhythmProblems(eventsPerMinute: number, rhythm: StreamRhythm, entityCount = 1) {
  const problems = new Set<RhythmProblem>();
  if (
    rhythm.scope === "PER_ENTITY" &&
    fastest(eventsPerMinute, rhythm) * rateFactor(rhythm, entityCount) > MAX_PER_MINUTE
  ) {
    problems.add("total");
  }
  if (rhythm.mode !== "RANDOM" && !isRate(eventsPerMinute)) problems.add("rate");
  if (rhythm.mode === "RANDOM") {
    if (!isRate(rhythm.minPerMinute)) problems.add("minPerMinute");
    if (!isRate(rhythm.maxPerMinute)) problems.add("maxPerMinute");
    if (rhythm.minPerMinute > rhythm.maxPerMinute) problems.add("range");
  }
  if (rhythm.mode === "BURSTS") {
    const every = rhythm.burstEverySeconds;
    if (!Number.isInteger(every) || every < 2 || every > MAX_BURST_SECONDS) {
      problems.add("burstEverySeconds");
    }
    const length = rhythm.burstSeconds;
    if (!Number.isInteger(length) || length < 1 || length >= every) problems.add("burstSeconds");
    if (!isRate(rhythm.burstPerMinute)) problems.add("burstPerMinute");
  }
  const { stop } = rhythm;
  if (
    stop &&
    !(Number.isInteger(stop.value) && stop.value >= 1 && stop.value <= MAX_STOP[stop.kind])
  ) {
    problems.add("stop");
  }
  if (rhythm.mode === "DAILY") {
    const factor = rhythm.peakFactor;
    if (!(factor >= 1 && factor <= MAX_PEAK_FACTOR)) problems.add("peakFactor");
  }
  return problems;
}

/** Points of the preview: every 5 seconds for 10 minutes, or every 15 minutes for a day. */
export const WINDOW_STEP_SECONDS = 5;
export const WINDOW_POINTS = 120;
export const DAY_STEP_MINUTES = 15;
export const DAY_POINTS = 96;

/** How the rate of the day rises towards the peak hour and falls after it, from 0 to 1. */
const nearPeak = (hour: number, peak: number) => {
  const distance = Math.min(Math.abs(hour - peak), 24 - Math.abs(hour - peak));
  return Math.exp(-(distance * distance) / 8);
};

const perSecond = (perMinute: number) => Math.round((perMinute / 60) * 100) / 100;

/**
 * The events per second the stream would send, point by point: over the next ten minutes, or
 * over a day when the rhythm follows the hours.
 */
export function rateSeries(eventsPerMinute: number, rhythm: StreamRhythm): number[] {
  const random = seeded(7);
  switch (rhythm.mode) {
    case "RANDOM":
      return Array.from({ length: WINDOW_POINTS }, () =>
        perSecond(
          rhythm.minPerMinute + random() * Math.max(0, rhythm.maxPerMinute - rhythm.minPerMinute),
        ),
      );
    case "BURSTS":
      return Array.from({ length: WINDOW_POINTS }, (_, index) => {
        const second = (index * WINDOW_STEP_SECONDS) % Math.max(rhythm.burstEverySeconds, 1);
        return perSecond(second < rhythm.burstSeconds ? rhythm.burstPerMinute : eventsPerMinute);
      });
    case "DAILY":
      return Array.from({ length: DAY_POINTS }, (_, index) => {
        const hour = (index * DAY_STEP_MINUTES) / 60;
        const factor = 1 + (rhythm.peakFactor - 1) * nearPeak(hour, rhythm.peakHour);
        return perSecond(eventsPerMinute * factor * (0.95 + random() * 0.1));
      });
    default:
      return Array.from({ length: WINDOW_POINTS }, () => perSecond(eventsPerMinute));
  }
}

/** The average and busiest rate of a series, and the events an hour it adds up to. */
export function rateStats(series: number[]) {
  const average = series.reduce((sum, value) => sum + value, 0) / Math.max(series.length, 1);
  return {
    average: Math.round(average * 100) / 100,
    peak: Math.max(0, ...series),
    perHour: Math.round(average * 3600),
  };
}
