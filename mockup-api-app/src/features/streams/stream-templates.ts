import type { IconKey } from "@/components/icons/catalog";
import { FIXED, ONE_OF } from "@/features/resources/generators";
import { newField, type FieldType, type ResourceField } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";

import type { StateValue, StreamEmitter } from "./stream-emitter";

/** Shorthands for the fields a template's events carry. */
export const streamField = {
  /** The id of the source that sends the event. */
  id: (name: string) => newField({ name, generator: "source.id" }),
  /** One of the source's traits. */
  trait: (name: string, type: FieldType = "STRING") =>
    newField({ name, type, generator: "source.trait", args: [name] }),
  /** One of the source's state values, as it is now. */
  state: (name: string, type: FieldType = "NUMBER") =>
    newField({ name, type, generator: "source.state", args: [name] }),
  /** The state the source is in, such as "charging". */
  status: (name: string) => newField({ name, generator: "source.status" }),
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

/**
 * A live value of a template's source: its range, where it starts (null for anywhere in the
 * range) and how much it moves.
 */
export const state = (
  name: string,
  change: StateValue["change"],
  [floor, ceiling]: [number, number],
  start: [number, number] | null,
  amount: number,
  extra: Partial<StateValue> = {},
): StateValue => ({
  name,
  startMin: start?.[0] ?? null,
  startMax: start?.[1] ?? null,
  change,
  amount,
  periodMinutes: 30,
  floor,
  ceiling,
  decimals: 1,
  unit: null,
  ...extra,
});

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
  /** What sends the events: what each source is and what it keeps over time. */
  emitter: StreamEmitter;
}

/** Templates a stream of its own fields starts from, in the order they are offered. */
export const STREAM_TEMPLATES: Record<StreamTemplate, TemplateSpec> = {
  BLANK: {
    icon: "chart",
    chartField: "value",
    unit: null,
    sample: { id: "3f6c2a90-8d41-4b7e-a512-6e0c9d3b7f21", value: 50 },
    // Each event has an id of its own; sources are optional and start off.
    fields: [newField({ name: "id", type: "UUID" }), f.wave("value", [50, 10, 4])],
    signal: { base: 50, swing: 10, noise: 4 },
    eventsPerMinute: 60,
    entityCount: 1,
    emitter: {
      enabled: false,
      name: "Fuente",
      icon: "chart",
      idPrefix: "item-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [],
      state: [state("value", "WAVE", [0, 100], [40, 60], 10)],
    },
  },
  SENSORS: {
    icon: "temperature",
    chartField: "humidity",
    unit: "%",
    sample: {
      sensorId: "hum-07",
      zone: "Invernadero 2",
      humidity: 63.4,
      temperature: 22.1,
      battery: 87,
    },
    fields: [
      f.id("sensorId"),
      f.trait("zone"),
      f.state("humidity"),
      f.state("temperature"),
      f.state("battery", "INTEGER"),
    ],
    signal: { base: 62, swing: 6, noise: 1.2, spikeEvery: 17, spike: 9 },
    eventsPerMinute: 480,
    entityCount: 20,
    emitter: {
      enabled: true,
      name: "Sensor de humedad",
      icon: "temperature",
      idPrefix: "hum-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.oneOf("zone", ["Invernadero 1", "Invernadero 2", "Bodega"]),
        f.oneOf("model", ["HX-100", "HX-200"]),
        f.fixed("firmware", "2.1"),
      ],
      state: [
        state("humidity", "WAVE", [30, 90], null, 6, {
          periodMinutes: 60,
          unit: "%",
        }),
        state("temperature", "DRIFT", [-10, 50], [18, 25], 0.05, { unit: "°C" }),
        state("battery", "DOWN", [0, 100], [70, 100], 1, { decimals: 0, unit: "%" }),
      ],
    },
  },
  STOCKS: {
    icon: "trading",
    chartField: "price",
    unit: "USD",
    sample: { ticker: "ACME", price: 184.22, change: 0.42, volume: 1200, feedId: "feed-01" },
    fields: [
      f.oneOf("ticker", ["ACME", "NOVA", "ORBE", "TSLA"]),
      f.walk("price", [184, 3, 1.6]),
      f.faker("change", "NUMBER", "number.float", [-2, 2, 2]),
      f.faker("volume", "INTEGER", "number.int", [100, 5000]),
      f.id("feedId"),
    ],
    signal: { base: 184, swing: 3, noise: 1.6, walk: true },
    eventsPerMinute: 120,
    entityCount: 2,
    emitter: {
      enabled: true,
      name: "Feed de cotizaciones",
      icon: "trading",
      idPrefix: "feed-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [f.oneOf("exchange", ["NYSE", "NASDAQ"]), f.oneOf("region", ["us-east", "eu-west"])],
      state: [
        state("latencyMs", "WAVE", [1, 500], [20, 40], 10, {
          periodMinutes: 15,
          decimals: 0,
          unit: "ms",
        }),
      ],
    },
  },
  TRANSACTIONS: {
    icon: "bank",
    chartField: "amount",
    unit: "MXN",
    sample: {
      id: "tx-8241",
      terminalId: "pos-03",
      city: "Monterrey",
      accountId: "102938",
      type: "transferencia",
      amount: 850.5,
      currency: "MXN",
      status: "aprobada",
    },
    fields: [
      f.faker("id", "STRING", "string.numeric", [4]),
      f.id("terminalId"),
      f.trait("city"),
      f.faker("accountId", "STRING", "string.numeric", [6]),
      f.oneOf("type", ["transferencia", "pago", "retiro", "deposito"]),
      f.wave("amount", [850, 300, 220, 11, 2400]),
      f.fixed("currency", "MXN"),
      f.oneOf("status", ["aprobada", "rechazada", "pendiente"]),
    ],
    signal: { base: 850, swing: 300, noise: 220, spikeEvery: 11, spike: 2400 },
    eventsPerMinute: 1200,
    entityCount: 12,
    emitter: {
      enabled: true,
      name: "Terminal de pago",
      icon: "store",
      idPrefix: "pos-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.faker("merchant", "STRING", "company.name"),
        f.oneOf("city", ["CDMX", "Monterrey", "Guadalajara"]),
      ],
      state: [
        state("battery", "DOWN", [0, 100], [60, 100], 4, { decimals: 0, unit: "%" }),
        state("paymentsToday", "UP", [0, 1000], [0, 30], 40, { decimals: 0 }),
      ],
    },
  },
  GPS: {
    icon: "truck",
    chartField: "speed",
    unit: "km/h",
    sample: { vehicleId: "camion-14", lat: 19.43, lng: -99.13, speed: 48, heading: 270 },
    fields: [
      f.id("vehicleId"),
      f.faker("lat", "NUMBER", "location.latitude", [19.3, 19.5, 4]),
      f.faker("lng", "NUMBER", "location.longitude", [-99.2, -99, 4]),
      f.state("speed", "INTEGER"),
      f.faker("heading", "INTEGER", "number.int", [0, 359]),
    ],
    signal: { base: 48, swing: 14, noise: 5 },
    eventsPerMinute: 600,
    entityCount: 60,
    emitter: {
      enabled: true,
      name: "Rastreador GPS",
      icon: "truck",
      idPrefix: "camion-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.faker("driver", "STRING", "person.fullName"),
        f.oneOf("capacity", ["3.5 t", "10 t", "20 t"]),
      ],
      state: [
        state("speed", "WAVE", [0, 140], [40, 60], 14, {
          periodMinutes: 20,
          decimals: 0,
          unit: "km/h",
        }),
        state("fuel", "DOWN", [0, 100], [60, 100], 8, { decimals: 0, unit: "%" }),
        state("odometer", "UP", [0, 500000], [10000, 90000], 50, { decimals: 0, unit: "km" }),
      ],
    },
  },
  LOGS: {
    icon: "server",
    chartField: "latencyMs",
    unit: "ms",
    sample: {
      service: "api-01",
      region: "us-east",
      level: "info",
      route: "/orders",
      status: 200,
      latencyMs: 120,
    },
    fields: [
      f.id("service"),
      f.trait("region"),
      f.oneOf("level", ["info", "warn", "error"]),
      f.oneOf("route", ["/orders", "/users", "/payments"]),
      f.oneOf("status", [200, 201, 404, 500], "INTEGER"),
      f.wave("latencyMs", [120, 30, 25, 13, 900]),
    ],
    signal: { base: 120, swing: 30, noise: 25, spikeEvery: 13, spike: 900, integer: true },
    eventsPerMinute: 1800,
    entityCount: 8,
    emitter: {
      enabled: true,
      name: "Servidor",
      icon: "server",
      idPrefix: "api-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.oneOf("region", ["us-east", "eu-west", "sa-east"]),
        f.oneOf("version", ["1.8.2", "1.9.0"]),
      ],
      state: [
        state("cpu", "WAVE", [0, 100], [25, 55], 20, {
          periodMinutes: 15,
          decimals: 0,
          unit: "%",
        }),
        state("memory", "DRIFT", [0, 100], [40, 70], 0.3, { decimals: 0, unit: "%" }),
      ],
    },
  },
  WEB_ANALYTICS: {
    icon: "globe",
    chartField: "durationMs",
    unit: "ms",
    sample: {
      sessionId: "nav-0193",
      event: "page_view",
      page: "/productos",
      referrer: "google",
      device: "móvil",
      country: "MX",
      durationMs: 3400,
    },
    fields: [
      f.id("sessionId"),
      f.oneOf("event", ["page_view", "click", "scroll", "add_to_cart", "purchase"]),
      f.oneOf("page", ["/", "/productos", "/producto/42", "/carrito", "/checkout"]),
      f.oneOf("referrer", ["google", "directo", "instagram", "newsletter"]),
      f.trait("device"),
      f.trait("country"),
      f.wave("durationMs", [3400, 1200, 900, 19, 12000]),
    ],
    signal: { base: 3400, swing: 1200, noise: 900, spikeEvery: 19, spike: 12000, integer: true },
    eventsPerMinute: 900,
    entityCount: 50,
    emitter: {
      enabled: true,
      name: "Navegador",
      icon: "globe",
      idPrefix: "nav-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.oneOf("device", ["escritorio", "móvil", "tableta"]),
        f.oneOf("browser", ["Chrome", "Safari", "Firefox", "Edge"]),
        f.oneOf("country", ["MX", "CO", "AR", "ES", "US"]),
      ],
      state: [state("pagesViewed", "UP", [0, 200], [0, 3], 2, { decimals: 0 })],
    },
  },
  ORDERS: {
    icon: "cart",
    chartField: "total",
    unit: "MXN",
    sample: {
      orderId: "481920",
      storeId: "tienda-02",
      channel: "app",
      customer: "Lucía Herrera",
      items: 3,
      total: 1249.9,
      currency: "MXN",
      payment: "tarjeta",
      status: "pagado",
    },
    fields: [
      f.faker("orderId", "STRING", "string.numeric", [6]),
      f.id("storeId"),
      f.trait("channel"),
      f.faker("customer", "STRING", "person.fullName"),
      f.faker("items", "INTEGER", "number.int", [1, 6]),
      f.wave("total", [640, 220, 150, 9, 3200]),
      f.fixed("currency", "MXN"),
      f.oneOf("payment", ["tarjeta", "transferencia", "efectivo", "vale"]),
      f.oneOf("status", ["creado", "pagado", "enviado", "entregado", "cancelado"]),
    ],
    signal: { base: 640, swing: 220, noise: 150, spikeEvery: 9, spike: 3200 },
    eventsPerMinute: 240,
    entityCount: 6,
    emitter: {
      enabled: true,
      name: "Tienda",
      icon: "store",
      idPrefix: "tienda-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.oneOf("channel", ["web", "app", "sucursal"]),
        f.oneOf("city", ["CDMX", "Monterrey", "Guadalajara", "Puebla"]),
      ],
      state: [state("ordersToday", "UP", [0, 5000], [0, 40], 25, { decimals: 0 })],
    },
  },
  SMART_HOME: {
    icon: "home",
    chartField: "power",
    unit: "W",
    sample: {
      deviceId: "casa-07",
      room: "sala",
      kind: "termostato",
      status: "encendido",
      power: 42,
      temperature: 22.5,
    },
    fields: [
      f.id("deviceId"),
      f.trait("room"),
      f.trait("kind"),
      f.oneOf("status", ["encendido", "apagado"]),
      f.state("power", "INTEGER"),
      f.state("temperature"),
    ],
    signal: { base: 42, swing: 18, noise: 6, spikeEvery: 23, spike: 900, integer: true },
    eventsPerMinute: 180,
    entityCount: 15,
    emitter: {
      enabled: true,
      name: "Dispositivo",
      icon: "home",
      idPrefix: "casa-",
      states: [],
      seed: 0,
      pinned: {},
      traits: [
        f.oneOf("room", ["sala", "cocina", "recámara", "baño", "cochera"]),
        f.oneOf("kind", ["termostato", "foco", "enchufe", "cámara"]),
      ],
      state: [
        state("power", "WAVE", [0, 2000], [5, 80], 18, {
          periodMinutes: 45,
          decimals: 0,
          unit: "W",
        }),
        state("temperature", "DRIFT", [10, 35], [19, 25], 0.05, { unit: "°C" }),
      ],
    },
  },
};

// The keys of a record typed by StreamTemplate are exactly the templates.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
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
