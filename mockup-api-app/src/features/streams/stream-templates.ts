import type { IconKey } from "@/components/icons/catalog";
import { FIXED, ONE_OF } from "@/features/resources/generators";
import { newField, type FieldType, type ResourceField } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";

/** Shorthands for the fields a template's events carry. */
export const streamField = {
  entity: (name: string, prefix: string) =>
    newField({ name, generator: "stream.entity", args: [prefix] }),
  wave: (name: string, args: number[]) =>
    newField({ name, type: "NUMBER", generator: "stream.wave", args }),
  walk: (name: string, args: number[]) =>
    newField({ name, type: "NUMBER", generator: "stream.walk", args }),
  oneOf: (name: string, values: Array<string | number>, type: FieldType = "STRING") =>
    newField({ name, type, generator: ONE_OF, args: values }),
  fixed: (name: string, value: unknown, type: FieldType = "STRING") =>
    newField({ name, type, generator: FIXED, value }),
  faker: (name: string, type: FieldType, generator: string, args: number[] = []) =>
    newField({ name, type, generator, args }),
};
const f = streamField;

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
  /** What each event carries and how its values are made. */
  fields: ResourceField[];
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
    fields: [f.entity("id", "item-"), f.wave("value", [50, 10, 4])],
    signal: { base: 50, swing: 10, noise: 4 },
    eventsPerMinute: 60,
    entityCount: 1,
  },
  SENSORS: {
    icon: "temperature",
    chartField: "humidity",
    unit: "%",
    sample: { sensorId: "hum-07", zone: "Invernadero 2", humidity: 63.4, temperature: 22.1 },
    fields: [
      f.entity("sensorId", "hum-"),
      f.oneOf("zone", ["Invernadero 1", "Invernadero 2", "Bodega"]),
      f.wave("humidity", [62, 6, 1.2, 17, 9]),
      f.wave("temperature", [22, 2, 0.5]),
      f.faker("battery", "INTEGER", "number.int", [20, 100]),
    ],
    signal: { base: 62, swing: 6, noise: 1.2, spikeEvery: 17, spike: 9 },
    eventsPerMinute: 480,
    entityCount: 20,
  },
  STOCKS: {
    icon: "trading",
    chartField: "price",
    unit: "USD",
    sample: { ticker: "ACME", price: 184.22, change: 0.42, volume: 1200, exchange: "NYSE" },
    fields: [
      f.oneOf("ticker", ["ACME", "NOVA", "ORBE", "TSLA"]),
      f.walk("price", [184, 3, 1.6]),
      f.faker("change", "NUMBER", "number.float", [-2, 2, 2]),
      f.faker("volume", "INTEGER", "number.int", [100, 5000]),
      f.fixed("exchange", "NYSE"),
    ],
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
    fields: [
      f.faker("id", "STRING", "string.numeric", [4]),
      f.entity("accountId", "acc-"),
      f.oneOf("type", ["transferencia", "pago", "retiro", "deposito"]),
      f.wave("amount", [850, 300, 220, 11, 2400]),
      f.fixed("currency", "MXN"),
      f.oneOf("status", ["aprobada", "rechazada", "pendiente"]),
    ],
    signal: { base: 850, swing: 300, noise: 220, spikeEvery: 11, spike: 2400 },
    eventsPerMinute: 1200,
    entityCount: 1,
  },
  GPS: {
    icon: "truck",
    chartField: "speed",
    unit: "km/h",
    sample: { vehicleId: "camion-14", lat: 19.43, lng: -99.13, speed: 48, heading: 270 },
    fields: [
      f.entity("vehicleId", "camion-"),
      f.faker("lat", "NUMBER", "location.latitude", [19.3, 19.5, 4]),
      f.faker("lng", "NUMBER", "location.longitude", [-99.2, -99, 4]),
      f.wave("speed", [48, 14, 5]),
      f.faker("heading", "INTEGER", "number.int", [0, 359]),
    ],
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
    fields: [
      f.entity("service", "api-"),
      f.oneOf("level", ["info", "warn", "error"]),
      f.oneOf("route", ["/orders", "/users", "/payments"]),
      f.oneOf("status", [200, 201, 404, 500], "INTEGER"),
      f.wave("latencyMs", [120, 30, 25, 13, 900]),
    ],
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
