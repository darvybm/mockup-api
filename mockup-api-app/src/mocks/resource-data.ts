import { fakerES_MX as faker } from "@faker-js/faker";

import { FIXED, GENERATOR_BY_KEY, ONE_OF } from "@/features/resources/generators";
import type { ResourceField } from "@/features/resources/resource-fields";

type Options = Record<string, number | string | undefined>;

const num = (value: number | string | undefined, fallback: number) =>
  typeof value === "number" ? value : fallback;

const price = (options: Options) =>
  Number(
    faker.commerce.price({
      min: num(options.min, 1),
      max: num(options.max, 1000),
      dec: num(options.decimals, 2),
    }),
  );

/** The Faker.js call behind each generator, given its arguments by name. */
const CALLS: Record<string, (options: Options) => unknown> = {
  "person.fullName": () => faker.person.fullName(),
  "person.firstName": () => faker.person.firstName(),
  "person.lastName": () => faker.person.lastName(),
  "person.jobTitle": () => faker.person.jobTitle(),
  "person.bio": () => faker.person.bio(),
  "date.birthdate": (options) =>
    faker.date
      .birthdate({ mode: "age", min: num(options.minAge, 18), max: num(options.maxAge, 80) })
      .toISOString()
      .slice(0, 10),
  "internet.email": () => faker.internet.email().toLowerCase(),
  "internet.username": () => faker.internet.username().toLowerCase(),
  "internet.password": (options) => faker.internet.password({ length: num(options.length, 12) }),
  "internet.url": () => faker.internet.url(),
  "internet.domainName": () => faker.internet.domainName(),
  "internet.ip": () => faker.internet.ipv4(),
  "internet.ipv6": () => faker.internet.ipv6(),
  "phone.number": () => faker.phone.number(),
  "location.streetAddress": () => faker.location.streetAddress(),
  "location.city": () => faker.location.city(),
  "location.state": () => faker.location.state(),
  "location.country": () => faker.location.country(),
  "location.countryCode": () => faker.location.countryCode(),
  "location.zipCode": () => faker.location.zipCode(),
  "location.latitude": (options) =>
    faker.location.latitude({
      min: num(options.min, -90),
      max: num(options.max, 90),
      precision: num(options.decimals, 4),
    }),
  "location.longitude": (options) =>
    faker.location.longitude({
      min: num(options.min, -180),
      max: num(options.max, 180),
      precision: num(options.decimals, 4),
    }),
  "company.name": () => faker.company.name(),
  "company.catchPhrase": () => faker.company.catchPhrase(),
  "commerce.productName": () => faker.commerce.productName(),
  "commerce.department": () => faker.commerce.department(),
  "commerce.price": price,
  "commerce.isbn": () => faker.commerce.isbn(),
  "finance.amount": price,
  "finance.currencyCode": () => faker.finance.currencyCode(),
  "finance.accountNumber": () => faker.finance.accountNumber(),
  "book.title": () => faker.book.title(),
  "book.author": () => faker.book.author(),
  "book.genre": () => faker.book.genre(),
  "book.publisher": () => faker.book.publisher(),
  "music.genre": () => faker.music.genre(),
  "music.songName": () => faker.music.songName(),
  "lorem.word": () => faker.lorem.word(),
  "lorem.words": (options) => faker.lorem.words(num(options.count, 3)),
  "lorem.sentence": (options) => faker.lorem.sentence(num(options.words, 6)),
  "lorem.paragraph": (options) => faker.lorem.paragraph(num(options.sentences, 3)),
  "lorem.slug": (options) => faker.lorem.slug(num(options.count, 3)),
  "word.noun": () => faker.word.noun(),
  "word.adjective": () => faker.word.adjective(),
  "word.verb": () => faker.word.verb(),
  "number.int": (options) =>
    faker.number.int({ min: num(options.min, 1), max: num(options.max, 1000) }),
  "number.float": (options) =>
    faker.number.float({
      min: num(options.min, 0),
      max: num(options.max, 1000),
      fractionDigits: num(options.decimals, 2),
    }),
  "datatype.boolean": (options) =>
    faker.datatype.boolean({ probability: num(options.probability, 0.5) }),
  "date.recent": (options) => faker.date.recent({ days: num(options.days, 30) }).toISOString(),
  "date.soon": (options) => faker.date.soon({ days: num(options.days, 30) }).toISOString(),
  "date.past": (options) => faker.date.past({ years: num(options.years, 1) }).toISOString(),
  "date.future": (options) => faker.date.future({ years: num(options.years, 1) }).toISOString(),
  "date.anytime": () => faker.date.anytime().toISOString(),
  "string.uuid": () => faker.string.uuid(),
  "string.alphanumeric": (options) => faker.string.alphanumeric(num(options.length, 8)),
  "string.numeric": (options) => faker.string.numeric(num(options.length, 6)),
  "helpers.fromRegExp": (options) =>
    faker.helpers.fromRegExp(String(options.pattern ?? "[A-Z]{3}-[0-9]{4}")),
  "image.avatar": () => faker.image.avatar(),
  "image.url": (options) =>
    faker.image.url({ width: num(options.width, 640), height: num(options.height, 480) }),
  "color.human": () => faker.color.human(),
  "color.rgb": () => faker.color.rgb(),
  "animal.type": () => faker.animal.type(),
  "food.dish": () => faker.food.dish(),
  "vehicle.vehicle": () => faker.vehicle.vehicle(),
  // A stream's moving values, at a random moment of their wave or walk.
  "stream.wave": (options) => {
    const base = num(options.base, 50);
    const swing = num(options.swing, 10) * Math.sin(faker.number.float({ max: 2 * Math.PI }));
    const noise = num(options.noise, 2) * faker.number.float({ min: -1, max: 1 });
    const every = num(options.spikeEvery, 0);
    const spike =
      every > 0 && faker.number.int({ max: every - 1 }) === 0 ? num(options.spike, 0) : 0;
    return Math.round((base + swing + noise + spike) * 100) / 100;
  },
  "stream.walk": (options) => {
    const step = num(options.step, 2) * faker.number.float({ min: -3, max: 3 });
    const noise = num(options.noise, 1) * faker.number.float({ min: -1, max: 1 });
    return Math.round((num(options.base, 100) + step + noise) * 100) / 100;
  },
  // A source's values: the stream fills them from the source that sends each event.
  "source.id": () => "item-01",
  "source.trait": () => "",
  "source.state": () => 0,
  "source.status": () => "",
};

/** Generators the mock knows; the catalog and this table must list the same ones. */
export const KNOWN_GENERATORS = Object.keys(CALLS);

/** The ids of the resource at a base path, for fields that point to it. */
export type IdsOf = (basePath: string) => readonly unknown[];

function plain(field: ResourceField, index: number): unknown {
  switch (field.type) {
    case "UUID":
      return faker.string.uuid();
    case "INTEGER":
      return field.name === "id" ? index + 1 : faker.number.int({ min: 1, max: 100 });
    case "NUMBER":
      return faker.number.float({ min: 0, max: 1000, fractionDigits: 2 });
    case "BOOLEAN":
      return faker.datatype.boolean();
    case "DATE":
      return faker.date.recent({ days: 90 }).toISOString();
    default:
      return faker.lorem.word();
  }
}

function valueOf(field: ResourceField, index: number, idsOf: IdsOf): unknown {
  if (field.references) {
    const ids = idsOf(field.references);
    return ids.length > 0 ? faker.helpers.arrayElement(ids) : null;
  }
  if (field.generator === FIXED) return structuredClone(field.value ?? null);
  if (field.generator === ONE_OF) {
    if (field.args.length === 0) return null;
    const { weights } = field;
    return weights && weights.length > 0
      ? faker.helpers.weightedArrayElement(
          field.args.map((value, at) => ({ value, weight: Math.max(weights[at] ?? 1, 0.0001) })),
        )
      : faker.helpers.arrayElement(field.args);
  }
  if (field.type === "OBJECT" && !field.generator) {
    return recordOf(field.fields ?? [], index, idsOf);
  }
  if (field.type === "ARRAY" && !field.generator) {
    const [min, max] = field.args;
    const low = typeof min === "number" ? min : 1;
    const high = typeof max === "number" ? Math.max(max, low) : Math.max(low, 3);
    const item = field.items;
    return item
      ? Array.from({ length: faker.number.int({ min: low, max: high }) }, () =>
          valueOf(item, index, idsOf),
        )
      : [];
  }
  const generator = field.generator ? GENERATOR_BY_KEY.get(field.generator) : undefined;
  const call = field.generator ? CALLS[field.generator] : undefined;
  if (!generator || !call) return plain(field, index);
  const options: Options = {};
  generator.params.forEach((param, at) => {
    const value = field.args[at];
    options[param.name] =
      typeof value === "number" || typeof value === "string" ? value : undefined;
  });
  return call(options);
}

/** Optional fields are left empty now and then, as real data is. */
const OPTIONAL_EMPTY_RATE = 0.15;

function recordOf(fields: ResourceField[], index: number, idsOf: IdsOf, taken?: Set<unknown>[]) {
  return Object.fromEntries(
    fields.map((field, at) => {
      if (!field.required && faker.number.float() < OPTIONAL_EMPTY_RATE) {
        return [field.name, null];
      }
      let value = valueOf(field, index, idsOf);
      const seen = field.unique ? taken?.[at] : undefined;
      if (seen) {
        // A few more tries for a value nobody has; then the record's position makes it unique.
        for (let attempt = 0; seen.has(JSON.stringify(value)) && attempt < 20; attempt++) {
          value = valueOf(field, index, idsOf);
        }
        if (seen.has(JSON.stringify(value))) value = `${String(value)}-${index + 1}`;
        seen.add(JSON.stringify(value));
      }
      return [field.name, value];
    }),
  );
}

/** Records made up from the fields, as the server generates them. */
export function generateRecords(fields: ResourceField[], count: number, idsOf: IdsOf = () => []) {
  const taken = fields.map(() => new Set<unknown>());
  return Array.from({ length: count }, (_, index) => recordOf(fields, index, idsOf, taken));
}
