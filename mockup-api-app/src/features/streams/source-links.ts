import {
  childrenOf,
  newField,
  type FieldType,
  type ResourceField,
} from "@/features/resources/resource-fields";

import type { StreamEmitter } from "./stream-emitter";

export type LinkKind = "id" | "trait" | "state" | "status";

const GENERATOR_OF = {
  id: "source.id",
  trait: "source.trait",
  state: "source.state",
  status: "source.status",
} as const satisfies Record<LinkKind, string>;

const KIND_OF: Record<string, LinkKind> = {
  "source.id": "id",
  "source.trait": "trait",
  "source.state": "state",
  "source.status": "status",
};

/**
 * Something of the source a field can take its value from: its id, a trait, a live value or the
 * state it is in.
 */
export interface SourceLink {
  kind: LinkKind;
  /** The trait's or live value's name; null for the id and the state. */
  name: string | null;
  type: FieldType;
  generator: string;
  args: string[];
}

const link = (kind: LinkKind, name: string | null, type: FieldType): SourceLink => ({
  kind,
  name,
  type,
  generator: GENERATOR_OF[kind],
  args: name === null ? [] : [name],
});

/** What of a source fields can use, in the order it is offered: id, traits, live values, state. */
export function linksOf(emitter: StreamEmitter): SourceLink[] {
  if (!emitter.enabled) return [];
  return [
    link("id", null, "STRING"),
    ...emitter.traits
      .filter((trait) => trait.name.trim())
      .map((trait) => link("trait", trait.name, trait.type)),
    ...emitter.state
      .filter((value) => value.name.trim())
      .map((value) => link("state", value.name, value.decimals === 0 ? "INTEGER" : "NUMBER")),
    ...(emitter.states.length > 0 ? [link("status", null, "STRING")] : []),
  ];
}

/** What of the source a field takes, or null when it makes its own values. */
export function linkOfField(field: Pick<ResourceField, "generator" | "args">) {
  const kind = field.generator ? KIND_OF[field.generator] : undefined;
  if (!kind) return null;
  const name =
    kind === "id" || kind === "status"
      ? null
      : typeof field.args[0] === "string"
        ? field.args[0]
        : "";
  return { kind, name };
}

/** Whether a link points to the same thing as a field. */
export const isLinked = (
  field: Pick<ResourceField, "generator" | "args">,
  candidate: SourceLink,
) => {
  const own = linkOfField(field);
  return own !== null && own.kind === candidate.kind && own.name === candidate.name;
};

/** The names of fields, at any depth, that take something the source no longer has. */
export function brokenLinks(fields: ResourceField[], emitter: StreamEmitter): string[] {
  const links = linksOf(emitter);
  return fields.flatMap((field) => {
    const own = linkOfField(field) && !links.some((candidate) => isLinked(field, candidate));
    const children = childrenOf(field);
    return [...(own ? [field.name] : []), ...(children ? brokenLinks(children, emitter) : [])];
  });
}

/**
 * Where each thing of the source goes in the event: the paths of the fields that take it, keyed
 * by kind and name, such as "state:pm25" to ["particles"].
 */
export function sentAs(fields: ResourceField[], prefix = ""): Map<string, string[]> {
  const sent = new Map<string, string[]>();
  for (const field of fields) {
    const path = `${prefix}${field.name}`;
    const own = linkOfField(field);
    if (own) {
      const key = `${own.kind}:${own.name ?? ""}`;
      sent.set(key, [...(sent.get(key) ?? []), path]);
    }
    const children = childrenOf(field);
    if (children) {
      for (const [key, paths] of sentAs(children, `${path}.`)) {
        sent.set(key, [...(sent.get(key) ?? []), ...paths]);
      }
    }
  }
  return sent;
}

/** Fields with every nested field changed the same way. */
function mapFields(
  fields: ResourceField[],
  change: (field: ResourceField) => ResourceField,
): ResourceField[] {
  return fields.map((field) => {
    const next = change(field);
    if (next.type === "OBJECT" && next.fields) {
      return { ...next, fields: mapFields(next.fields, change) };
    }
    if (next.type === "ARRAY" && next.items?.fields) {
      return { ...next, items: { ...next.items, fields: mapFields(next.items.fields, change) } };
    }
    return next;
  });
}

/** The fields, with those that took a trait or state value now taking its new name. */
export const renameLinks = (fields: ResourceField[], kind: LinkKind, from: string, to: string) =>
  mapFields(fields, (field) => {
    const own = linkOfField(field);
    return own && own.kind === kind && own.name === from ? { ...field, args: [to] } : field;
  });

/** The fields, with those that took something of the source making values of their own type. */
export const unlinkAll = (fields: ResourceField[]) =>
  mapFields(fields, (field) =>
    linkOfField(field) ? { ...field, generator: null, args: [] } : field,
  );

/**
 * The trait renamed between two lists, if that is all that changed: same length and order,
 * one name different.
 */
export function renamedIn(before: readonly { name: string }[], after: readonly { name: string }[]) {
  if (before.length !== after.length) return null;
  const changed = before.flatMap((item, index) =>
    item.name === after[index]?.name ? [] : [{ from: item.name, to: after[index]?.name ?? "" }],
  );
  return changed.length === 1 ? (changed[0] ?? null) : null;
}

/** A new field taking a link's value, named after it. */
export const fieldOfLink = (candidate: SourceLink, name: string): ResourceField =>
  newField({ name, type: candidate.type, generator: candidate.generator, args: candidate.args });

type Pinned = StreamEmitter["pinned"];

/** What was set by hand, with one more value set for a source, by its number from 1. */
export const pinValue = (pinned: Pinned, source: number, name: string, value: unknown): Pinned => ({
  ...pinned,
  [source]: { ...pinned[String(source)], [name]: value },
});

/** What was set by hand, without one value of a source: it takes the drawn one again. */
export function unpinValue(pinned: Pinned, source: number, name: string): Pinned {
  const own = Object.fromEntries(
    Object.entries(pinned[String(source)] ?? {}).filter(([key]) => key !== name),
  );
  const rest = Object.fromEntries(Object.entries(pinned).filter(([key]) => key !== String(source)));
  return Object.keys(own).length > 0 ? { ...rest, [source]: own } : rest;
}

/** How many values were set by hand among the sources the stream has. */
export const countPinned = (emitter: Pick<StreamEmitter, "pinned">, count: number) =>
  Object.entries(emitter.pinned)
    .filter(([source]) => Number(source) >= 1 && Number(source) <= count)
    .reduce((total, [, values]) => total + Object.keys(values).length, 0);

/**
 * The source after a change, with what was set by hand following it: a renamed trait or live
 * value keeps its values under the new name, and one that is gone takes them with it.
 */
export function tidyPinned(before: StreamEmitter, after: StreamEmitter): StreamEmitter {
  if (
    Object.keys(after.pinned).length === 0 ||
    (after.traits === before.traits && after.state === before.state)
  ) {
    return after;
  }
  const renames = [renamedIn(before.traits, after.traits), renamedIn(before.state, after.state)];
  const names = new Set([...after.traits, ...after.state].map((item) => item.name));
  const pinned: Pinned = {};
  for (const [source, values] of Object.entries(after.pinned)) {
    const own = Object.fromEntries(
      Object.entries(values)
        .map(([name, value]): [string, unknown] => [
          renames.find((rename) => rename?.from === name)?.to ?? name,
          value,
        ])
        .filter(([name]) => names.has(name)),
    );
    if (Object.keys(own).length > 0) pinned[source] = own;
  }
  return { ...after, pinned };
}
