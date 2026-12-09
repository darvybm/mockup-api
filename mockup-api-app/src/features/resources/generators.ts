import type es from "@/i18n/locales/es.json";

import type { FieldType } from "./resource-fields";

/** Every generator has a name in the translations; the catalog may only list those. */
export type GeneratorKey = keyof (typeof es)["resources"]["generators"];

/** One argument of a generator, in the order it is written: $commerce.price(min, max, decimals). */
export interface GeneratorParam {
  name:
    | "min"
    | "max"
    | "decimals"
    | "length"
    | "count"
    | "words"
    | "sentences"
    | "days"
    | "years"
    | "minAge"
    | "maxAge"
    | "pattern"
    | "probability"
    | "width"
    | "height"
    | "base"
    | "swing"
    | "step"
    | "noise"
    | "spikeEvery"
    | "spike"
    | "prefix"
    | "name";
  kind: "number" | "text";
  default: number | string;
}

export type GeneratorCategory =
  | "person"
  | "internet"
  | "location"
  | "company"
  | "commerce"
  | "finance"
  | "book"
  | "text"
  | "number"
  | "date"
  | "identifier"
  | "media"
  | "other"
  | "stream"
  | "source";

/** A Faker.js function a field can call; the mock and the server run the same ones. */
export interface Generator {
  key: GeneratorKey;
  type: FieldType;
  category: GeneratorCategory;
  params: readonly GeneratorParam[];
  /** A value it could make, to show next to its name. */
  example: string;
}

const MIN = (value: number): GeneratorParam => ({ name: "min", kind: "number", default: value });
const MAX = (value: number): GeneratorParam => ({ name: "max", kind: "number", default: value });
const DECIMALS: GeneratorParam = { name: "decimals", kind: "number", default: 2 };

const make = (
  key: GeneratorKey,
  type: FieldType,
  category: GeneratorCategory,
  example: string,
  params: readonly GeneratorParam[] = [],
): Generator => ({ key, type, category, params, example });

export const GENERATORS: readonly Generator[] = [
  make("person.fullName", "STRING", "person", "Ana Torres"),
  make("person.firstName", "STRING", "person", "Lucía"),
  make("person.lastName", "STRING", "person", "Ramírez"),
  make("person.jobTitle", "STRING", "person", "Diseñadora de producto"),
  make("person.bio", "STRING", "person", "Fotógrafa y viajera"),
  make("date.birthdate", "DATE", "person", "1994-08-17", [
    { name: "minAge", kind: "number", default: 18 },
    { name: "maxAge", kind: "number", default: 80 },
  ]),

  make("internet.email", "STRING", "internet", "lucia.ramirez@example.com"),
  make("internet.username", "STRING", "internet", "lucia_r"),
  make("internet.password", "STRING", "internet", "x7Kp2mQa9LzR", [
    { name: "length", kind: "number", default: 12 },
  ]),
  make("internet.url", "STRING", "internet", "https://ejemplo.mx"),
  make("internet.domainName", "STRING", "internet", "ejemplo.mx"),
  make("internet.ip", "STRING", "internet", "192.168.10.24"),
  make("internet.ipv6", "STRING", "internet", "2001:db8::8a2e:370:7334"),
  make("phone.number", "STRING", "internet", "33 1234 5678"),

  make("location.streetAddress", "STRING", "location", "Av. Reforma 123"),
  make("location.city", "STRING", "location", "Guadalajara"),
  make("location.state", "STRING", "location", "Jalisco"),
  make("location.country", "STRING", "location", "México"),
  make("location.countryCode", "STRING", "location", "MX"),
  make("location.zipCode", "STRING", "location", "44100"),
  make("location.latitude", "NUMBER", "location", "20.6736", [MIN(-90), MAX(90), DECIMALS]),
  make("location.longitude", "NUMBER", "location", "-103.3440", [MIN(-180), MAX(180), DECIMALS]),

  make("company.name", "STRING", "company", "Grupo Andino"),
  make("company.catchPhrase", "STRING", "company", "Soluciones que crecen contigo"),
  make("commerce.productName", "STRING", "commerce", "Silla ergonómica"),
  make("commerce.department", "STRING", "commerce", "Hogar"),
  make("commerce.price", "NUMBER", "commerce", "18.50", [MIN(1), MAX(1000), DECIMALS]),
  make("commerce.isbn", "STRING", "commerce", "978-3-16-148410-0"),
  make("finance.amount", "NUMBER", "finance", "245.90", [MIN(1), MAX(1000), DECIMALS]),
  make("finance.currencyCode", "STRING", "finance", "MXN"),
  make("finance.accountNumber", "STRING", "finance", "48291537"),

  make("book.title", "STRING", "book", "El último faro"),
  make("book.author", "STRING", "book", "Carmen Ortiz"),
  make("book.genre", "STRING", "book", "Ciencia ficción"),
  make("book.publisher", "STRING", "book", "Editorial Norte"),
  make("music.genre", "STRING", "book", "Jazz"),
  make("music.songName", "STRING", "book", "Luna de agosto"),

  make("lorem.word", "STRING", "text", "lumen"),
  make("lorem.words", "STRING", "text", "dolor sit amet", [
    { name: "count", kind: "number", default: 3 },
  ]),
  make("lorem.sentence", "STRING", "text", "Vitae porta lectus nec.", [
    { name: "words", kind: "number", default: 6 },
  ]),
  make("lorem.paragraph", "STRING", "text", "Vitae porta lectus nec. Sed ut…", [
    { name: "sentences", kind: "number", default: 3 },
  ]),
  make("lorem.slug", "STRING", "text", "dolor-sit-amet", [
    { name: "count", kind: "number", default: 3 },
  ]),
  make("word.noun", "STRING", "text", "ventana"),
  make("word.adjective", "STRING", "text", "brillante"),
  make("word.verb", "STRING", "text", "explorar"),

  make("number.int", "INTEGER", "number", "42", [MIN(1), MAX(1000)]),
  make("number.float", "NUMBER", "number", "318.27", [MIN(0), MAX(1000), DECIMALS]),
  make("datatype.boolean", "BOOLEAN", "number", "true", [
    { name: "probability", kind: "number", default: 0.5 },
  ]),

  make("date.recent", "DATE", "date", "2026-11-30T14:05:00Z", [
    { name: "days", kind: "number", default: 30 },
  ]),
  make("date.soon", "DATE", "date", "2026-12-20T09:30:00Z", [
    { name: "days", kind: "number", default: 30 },
  ]),
  make("date.past", "DATE", "date", "2026-03-12T18:40:00Z", [
    { name: "years", kind: "number", default: 1 },
  ]),
  make("date.future", "DATE", "date", "2027-05-02T11:15:00Z", [
    { name: "years", kind: "number", default: 1 },
  ]),
  make("date.anytime", "DATE", "date", "2019-10-08T07:20:00Z"),

  make("string.uuid", "UUID", "identifier", "3f6c2a1e-8b4d-4c7a-9e2f-1a5b6c7d8e9f"),
  make("string.alphanumeric", "STRING", "identifier", "a8Fk2Lq9", [
    { name: "length", kind: "number", default: 8 },
  ]),
  make("string.numeric", "STRING", "identifier", "482915", [
    { name: "length", kind: "number", default: 6 },
  ]),
  make("helpers.fromRegExp", "STRING", "identifier", "ABC-1234", [
    { name: "pattern", kind: "text", default: "[A-Z]{3}-[0-9]{4}" },
  ]),

  make("image.avatar", "STRING", "media", "https://avatars.example.com/42.jpg"),
  make("image.url", "STRING", "media", "https://picsum.photos/640/480", [
    { name: "width", kind: "number", default: 640 },
    { name: "height", kind: "number", default: 480 },
  ]),
  make("color.human", "STRING", "media", "verde azulado"),
  make("color.rgb", "STRING", "media", "#3a7bd5"),

  make("animal.type", "STRING", "other", "zorro"),
  make("food.dish", "STRING", "other", "Chilaquiles"),
  make("vehicle.vehicle", "STRING", "other", "Nissan Versa"),
];

/**
 * Generators only a stream's fields use: values that move over time and the entity each event
 * belongs to, such as one of twenty sensors.
 */
export const STREAM_GENERATORS: readonly Generator[] = [
  make("stream.wave", "NUMBER", "stream", "62,4", [
    { name: "base", kind: "number", default: 50 },
    { name: "swing", kind: "number", default: 10 },
    { name: "noise", kind: "number", default: 2 },
    { name: "spikeEvery", kind: "number", default: 0 },
    { name: "spike", kind: "number", default: 0 },
  ]),
  make("stream.walk", "NUMBER", "stream", "184,22", [
    { name: "base", kind: "number", default: 100 },
    { name: "step", kind: "number", default: 2 },
    { name: "noise", kind: "number", default: 1 },
  ]),
];

/**
 * Values taken from the source that sends a stream's event: its id, one of its traits, or one of
 * its state values. The editor offers them one by one, from the stream's source.
 */
export const SOURCE_GENERATORS: readonly Generator[] = [
  make("source.id", "STRING", "source", "hum-07"),
  make("source.trait", "STRING", "source", "Bodega", [{ name: "name", kind: "text", default: "" }]),
  make("source.state", "NUMBER", "source", "63,4", [{ name: "name", kind: "text", default: "" }]),
  make("source.status", "STRING", "source", "charging"),
];

export const GENERATOR_BY_KEY: ReadonlyMap<string, Generator> = new Map(
  [...GENERATORS, ...STREAM_GENERATORS, ...SOURCE_GENERATORS].map((generator) => [
    generator.key,
    generator,
  ]),
);

/** Pseudo generators: one value picked from a list, and a constant. */
export const ONE_OF = "oneOf";
export const FIXED = "fixed";

/** The generators a field of a type can use, in catalog order. */
export const generatorsFor = (type: FieldType) =>
  GENERATORS.filter((generator) => generator.type === type);

/** Types whose fields may point to another resource's ids. */
export const REFERENCE_TYPES: readonly FieldType[] = ["INTEGER", "UUID", "STRING"];

/** Types a field may pick one of a list of values for. */
export const ONE_OF_TYPES: readonly FieldType[] = ["STRING", "INTEGER", "NUMBER"];
