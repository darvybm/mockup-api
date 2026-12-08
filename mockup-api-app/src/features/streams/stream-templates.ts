import type { IconKey } from "@/components/icons/catalog";
import type { Schemas } from "@/lib/api/client";

export type StreamTemplate = Schemas["StreamTemplate"];

/** The shape of a series: a slow wave or a random walk, noise and the odd spike. */
export interface Signal {
  base: number;
  swing: number;
  noise: number;
  walk?: boolean;
  spikeEvery?: number;
  spike?: number;
  /** Whole numbers that never go below zero, such as counts. */
  integer?: boolean;
}

export interface TemplateSpec {
  icon: IconKey;
  /** The numeric field the chart follows. */
  chartField: string;
  unit: string | null;
  sample: Record<string, unknown>;
  signal: Signal;
  eventsPerMinute: number;
  entityCount: number;
}

/** Templates a stream of its own fields starts from, in the order they are offered. */
export const STREAM_TEMPLATES: Record<StreamTemplate, TemplateSpec> = {
  BLANK: {
    icon: "chart",
    chartField: "value",
    unit: null,
    sample: { id: "item-01", value: 50 },
    signal: { base: 50, swing: 10, noise: 4 },
    eventsPerMinute: 60,
    entityCount: 1,
  },
  SENSORS: {
    icon: "temperature",
    chartField: "humidity",
    unit: "%",
    sample: { sensorId: "hum-07", zone: "Invernadero 2", humidity: 63.4, temperature: 22.1 },
    signal: { base: 62, swing: 6, noise: 1.2, spikeEvery: 17, spike: 9 },
    eventsPerMinute: 480,
    entityCount: 20,
  },
  STOCKS: {
    icon: "trading",
    chartField: "price",
    unit: "USD",
    sample: { ticker: "ACME", price: 184.22, change: 0.42, volume: 1200, exchange: "NYSE" },
    signal: { base: 184, swing: 3, noise: 1.6, walk: true },
    eventsPerMinute: 120,
    entityCount: 50,
  },
  TRANSACTIONS: {
    icon: "bank",
    chartField: "amount",
    unit: "MXN",
    sample: {
      id: "tx-8241",
      accountId: "acc-1029",
      type: "transferencia",
      amount: 850.5,
      currency: "MXN",
      status: "aprobada",
    },
    signal: { base: 850, swing: 300, noise: 220, spikeEvery: 11, spike: 2400 },
    eventsPerMinute: 1200,
    entityCount: 1,
  },
  GPS: {
    icon: "truck",
    chartField: "speed",
    unit: "km/h",
    sample: { vehicleId: "camion-14", lat: 19.43, lng: -99.13, speed: 48, heading: 270 },
    signal: { base: 48, swing: 14, noise: 5 },
    eventsPerMinute: 600,
    entityCount: 60,
  },
  LOGS: {
    icon: "server",
    chartField: "latencyMs",
    unit: "ms",
    sample: {
      service: "api-01",
      level: "info",
      route: "/orders",
      status: 200,
      latencyMs: 120,
    },
    signal: { base: 120, swing: 30, noise: 25, spikeEvery: 13, spike: 900, integer: true },
    eventsPerMinute: 1800,
    entityCount: 8,
  },
};

export const TEMPLATE_KEYS = Object.keys(STREAM_TEMPLATES) as StreamTemplate[];

/** Counts of events per interval, for streams that chart how many arrive. */
export const COUNT_SIGNAL: Signal = { base: 6, swing: 2, noise: 2, integer: true };

/** A series of this shape; `random` draws the noise, so a seeded one repeats. */
export function seriesOf(signal: Signal, length: number, random: () => number = Math.random) {
  const between = (min: number, max: number) => min + random() * (max - min);
  let level = signal.base;
  return Array.from({ length }, (_, index) => {
    level = signal.walk
      ? level + between(-signal.swing, signal.swing)
      : signal.base + signal.swing * Math.sin(index / 6);
    const spike = signal.spikeEvery && index % signal.spikeEvery === signal.spikeEvery - 3;
    const value = level + between(-signal.noise, signal.noise) + (spike ? (signal.spike ?? 0) : 0);
    return signal.integer ? Math.max(0, Math.round(value)) : Math.round(value * 100) / 100;
  });
}

/** What a stream that reads a resource sends for one of its records. */
export const eventOfRecord = (
  record: Record<string, unknown>,
  mode: Schemas["StreamResourceMode"],
): Record<string, unknown> => (mode === "CHANGES" ? { op: "created", ...record } : record);
