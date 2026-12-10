import { hasFieldErrors } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";

import { renamedIn, renameLinks } from "./source-links";
import { sourceSeed, type StreamEmitter } from "./stream-emitter";
import { seeded } from "./seeded";

export type SourceState = Schemas["StreamSourceState"];
export type Notice = Schemas["StreamNotice"];
export type Trigger = Schemas["StreamNoticeTrigger"];
export type TriggerKind = Schemas["StreamNoticeKind"];
export type Condition = Schemas["StreamCondition"];
export type ConditionOperator = Schemas["StreamConditionOperator"];

type Schema = Schemas["StreamUpdateRequest"];

export const TRIGGER_KINDS = [
  "ENTER",
  "EXIT",
  "WHEN",
  "EVERY",
] as const satisfies readonly TriggerKind[];

export const OPERATORS = [
  "LT",
  "LTE",
  "GT",
  "GTE",
  "EQ",
  "NEQ",
] as const satisfies readonly ConditionOperator[];

export const OPERATOR_SIGN: Record<ConditionOperator, string> = {
  LT: "<",
  LTE: "≤",
  GT: ">",
  GTE: "≥",
  EQ: "=",
  NEQ: "≠",
};

/** Up to 100 states for a source. */
export const MAX_STATES = 100;

export const DEFAULT_TYPE_FIELD = "type";
export const DEFAULT_EVENT_NAME = "update";

const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TYPE_NAME = /^[A-Za-z0-9_.:-]{1,40}$/;

const freeName = (base: string, taken: readonly string[]) => {
  let name = base;
  for (let index = 2; taken.includes(name); index += 1) name = `${base}${index}`;
  return name;
};

/** A new state: the first takes every source at the start; later ones none. */
export const newState = (states: readonly SourceState[]): SourceState => ({
  name: freeName(
    states.length === 0 ? "active" : "state",
    states.map((state) => state.name),
  ),
  startPercent: states.length === 0 ? 100 : 0,
  minMinutes: 5,
  maxMinutes: 15,
  next: [],
  silent: false,
  hold: [],
});

/**
 * A new notice: on entering the first state when the source has states, otherwise when the first
 * live value meets a condition, otherwise every minute.
 */
export function newNotice(notices: readonly Notice[], emitter: StreamEmitter): Notice {
  const states = emitter.enabled ? emitter.states : [];
  const values = emitter.enabled ? emitter.state : [];
  const trigger: Trigger =
    states.length > 0
      ? { kind: "ENTER", states: [states[0]!.name], condition: null, everySeconds: 60 }
      : values.length > 0
        ? {
            kind: "WHEN",
            states: [],
            condition: { value: values[0]!.name, operator: "GT", number: values[0]!.ceiling },
            everySeconds: 60,
          }
        : { kind: "EVERY", states: [], condition: null, everySeconds: 60 };
  return {
    name: freeName(
      "notice",
      notices.map((notice) => notice.name),
    ),
    fields: [],
    trigger,
  };
}

export type StateProblem = "name" | "taken" | "duration" | "next" | "hold";

/** What keeps the states from being saved: each state's, and whether the starts add up. */
export function statesProblems(emitter: StreamEmitter) {
  const states = emitter.enabled ? emitter.states : [];
  const names = states.map((state) => state.name.trim());
  const values = new Set(emitter.state.map((value) => value.name));
  const each = states.map((state, index) => {
    const problems = new Set<StateProblem>();
    const name = names[index] ?? "";
    if (!NAME.test(name)) problems.add("name");
    else if (names.indexOf(name) < index) problems.add("taken");
    if (!(
      Number.isInteger(state.minMinutes) &&
      Number.isInteger(state.maxMinutes) &&
      state.minMinutes >= 1 &&
      state.maxMinutes >= state.minMinutes
    )) {
      problems.add("duration");
    }
    if (
      state.next.some(
        (next) => !names.includes(next.to) || !(Number.isInteger(next.weight) && next.weight >= 1),
      )
    ) {
      problems.add("next");
    }
    if (state.hold.some((hold) => !values.has(hold.value) || !Number.isFinite(hold.to))) {
      problems.add("hold");
    }
    return problems;
  });
  const total = states.reduce((sum, state) => sum + state.startPercent, 0);
  const starts =
    states.length > 0 &&
    (total !== 100 ||
      states.some((state) => !(Number.isInteger(state.startPercent) && state.startPercent >= 0)));
  const tooMany = states.length > MAX_STATES;
  return { each, starts, tooMany, any: starts || tooMany || each.some((set) => set.size > 0) };
}

export type NoticeProblem = "name" | "taken" | "states" | "condition" | "every" | "fields";

type EventsPart = Pick<
  Schema,
  "source" | "fields" | "emitter" | "fieldStates" | "notices" | "typeField" | "eventName"
>;

/**
 * What keeps the events from being saved: the states a field or the regular events name, each
 * notice's problems, and the type field's and regular name's.
 */
export function eventProblems(schema: EventsPart) {
  const none = { fieldStates: false, each: [], typeField: false, eventName: false };
  if (schema.source !== "FIELDS") return { ...none, any: false };
  // Checked against what the source keeps even while off, so turning it off loses nothing.
  const emitter = schema.emitter;
  const states = new Set(emitter.states.map((state) => state.name));
  const values = new Set(emitter.state.map((value) => value.name));
  const common = new Set(schema.fields.map((field) => field.name.trim()));
  const fieldStates = Object.entries(schema.fieldStates).some(
    ([field, list]) =>
      !common.has(field) || list.length === 0 || list.some((state) => !states.has(state)),
  );
  if (schema.notices.length === 0) {
    return { ...none, fieldStates, any: fieldStates };
  }
  const typeField = schema.typeField.trim();
  const eventName = schema.eventName.trim();
  const names = schema.notices.map((notice) => notice.name.trim());
  const each = schema.notices.map((notice, index) => {
    const problems = new Set<NoticeProblem>();
    const { trigger } = notice;
    const name = names[index] ?? "";
    if (!TYPE_NAME.test(name)) problems.add("name");
    else if (names.indexOf(name) < index || name === eventName) problems.add("taken");
    if (
      (trigger.kind === "ENTER" || trigger.kind === "EXIT") &&
      (trigger.states.length === 0 || trigger.states.some((state) => !states.has(state)))
    ) {
      problems.add("states");
    }
    if (
      trigger.kind === "WHEN" &&
      !(
        trigger.condition &&
        values.has(trigger.condition.value) &&
        Number.isFinite(trigger.condition.number)
      )
    ) {
      problems.add("condition");
    }
    if (
      trigger.kind === "EVERY" &&
      !(Number.isInteger(trigger.everySeconds) && trigger.everySeconds >= 1)
    ) {
      problems.add("every");
    }
    if (
      hasFieldErrors(notice.fields) ||
      notice.fields.some(
        (field) => common.has(field.name.trim()) || field.name.trim() === typeField,
      )
    ) {
      problems.add("fields");
    }
    return problems;
  });
  const badField = !NAME.test(typeField) || common.has(typeField);
  const badName = !TYPE_NAME.test(eventName);
  return {
    fieldStates,
    each,
    typeField: badField,
    eventName: badName,
    any: fieldStates || badField || badName || each.some((set) => set.size > 0),
  };
}

/** The fields' states after the fields changed: a renamed field keeps its states, a gone one drops. */
export function followFields(
  fieldStates: Schema["fieldStates"],
  before: readonly { name: string }[],
  after: readonly { name: string }[],
): Schema["fieldStates"] {
  const renamed = renamedIn(before, after);
  const names = new Set(after.map((field) => field.name));
  return Object.fromEntries(
    Object.entries(fieldStates)
      .map(([field, list]): [string, string[]] => [
        renamed && field === renamed.from ? renamed.to : field,
        list,
      ])
      .filter(([field]) => names.has(field)),
  );
}

/** Whether a live value meets a condition. */
export function meets(condition: Condition, value: number) {
  switch (condition.operator) {
    case "LT":
      return value < condition.number;
    case "LTE":
      return value <= condition.number;
    case "GT":
      return value > condition.number;
    case "GTE":
      return value >= condition.number;
    case "EQ":
      return value === condition.number;
    default:
      return value !== condition.number;
  }
}

const renameIn = (list: string[], from: string, to: string) =>
  list.map((item) => (item === from ? to : item));

/**
 * The schema after a change to its source, with what names a state, a live value or a trait
 * following it: a renamed one is renamed where it is used, in the states, fields and notices,
 * and a state or live value that is gone is dropped from there.
 */
export function followSource(before: Schema, after: Schema): Schema {
  const was = before.emitter;
  const now = after.emitter;
  if (was.states === now.states && was.state === now.state && was.traits === now.traits) {
    return after;
  }
  const state = renamedIn(was.states, now.states);
  const value = renamedIn(was.state, now.state);
  const trait = renamedIn(was.traits, now.traits);
  const stateNames = new Set(now.states.map((item) => item.name));
  const valueNames = new Set(now.state.map((item) => item.name));
  const toState = (name: string) => (state && name === state.from ? state.to : name);
  const toValue = (name: string) => (value && name === value.from ? value.to : name);

  const states = now.states.map((item) => ({
    ...item,
    next: item.next
      .map((next) => ({ ...next, to: toState(next.to) }))
      .filter((next) => stateNames.has(next.to)),
    hold: item.hold
      .map((hold) => ({ ...hold, value: toValue(hold.value) }))
      .filter((hold) => valueNames.has(hold.value)),
  }));
  const keepStates = (list: string[]) =>
    (state ? renameIn(list, state.from, state.to) : list).filter((name) => stateNames.has(name));
  const notices = after.notices.map((notice) => {
    const condition = notice.trigger.condition && {
      ...notice.trigger.condition,
      value: toValue(notice.trigger.condition.value),
    };
    let fields = notice.fields;
    if (trait) fields = renameLinks(fields, "trait", trait.from, trait.to);
    if (value) fields = renameLinks(fields, "state", value.from, value.to);
    return {
      ...notice,
      fields,
      trigger: {
        ...notice.trigger,
        states: keepStates(notice.trigger.states),
        condition: condition && valueNames.has(condition.value) ? condition : null,
      },
    };
  });
  // A field whose states are all gone has a value again in every state.
  const fieldStates = Object.fromEntries(
    Object.entries(after.fieldStates)
      .map(([field, list]): [string, string[]] => [field, keepStates(list)])
      .filter(([, list]) => list.length > 0),
  );
  return {
    ...after,
    emitter: { ...now, states },
    notices,
    fieldStates,
  };
}

/** Picks one item by weight with a random number from 0 to 1. */
export function pickByWeight<T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  random: number,
) {
  const total = items.reduce((sum, item) => sum + Math.max(weightOf(item), 0), 0);
  let left = random * total;
  for (const item of items) {
    left -= Math.max(weightOf(item), 0);
    if (left < 0) return item;
  }
  return items.at(-1);
}

/** How far the state of a source is followed: a week, past which it starts over. */
const STATE_HORIZON_MINUTES = 7 * 24 * 60;

/**
 * The state a source is in at a minute, from 0: it starts in one by the shares, stays a drawn
 * while and moves on by the weights. The seed of the source makes it tell the same story every
 * time; null when the source has no states.
 */
export function stateAt(emitter: StreamEmitter, index: number, minute: number): SourceState | null {
  const { states } = emitter;
  if (states.length === 0) return null;
  const random = seeded(sourceSeed(index, emitter.seed) + 7);
  let current = pickByWeight(states, (state) => state.startPercent, random()) ?? states[0]!;
  let left = minute % STATE_HORIZON_MINUTES;
  for (let step = 0; step < 10_000; step += 1) {
    const min = Math.max(current.minMinutes, 1);
    const stay = min + random() * Math.max(current.maxMinutes - min, 0);
    if (left < stay || current.next.length === 0) return current;
    left -= stay;
    const to = pickByWeight(current.next, (next) => next.weight, random())?.to;
    current = states.find((state) => state.name === to) ?? current;
  }
  return current;
}
