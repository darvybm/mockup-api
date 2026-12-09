import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconChevronDown, IconClose, IconDelete, IconPlus } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { SearchInput } from "@/components/ui/SearchInput";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import type { ResourceSummary } from "@/features/resources/api";
import { FieldsEditor, type RowExtras } from "@/features/resources/FieldsEditor";
import type { LinkOption } from "@/features/resources/GeneratorPicker";
import { STREAM_GENERATORS } from "@/features/resources/generators";
import { newField, type ResourceField } from "@/features/resources/resource-fields";
import { cn } from "@/lib/cn";

import type { StreamSchema } from "./api";
import { Group } from "./StreamGroup";
import {
  eventProblems,
  newNotice,
  OPERATOR_SIGN,
  OPERATORS,
  TRIGGER_KINDS,
  type Notice,
  type NoticeProblem,
  type Trigger,
  type TriggerKind,
} from "./stream-events";

const ADD_BUTTON =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand-text transition-colors hover:bg-brand-soft/40";

/** States to pick from, as pills that toggle. */
function Pills({
  states,
  value,
  onChange,
  label,
  invalid = false,
  small = false,
}: {
  states: string[];
  value: string[];
  onChange: (value: string[]) => void;
  label: string;
  invalid?: boolean;
  small?: boolean;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1.5">
      <legend className="sr-only">{label}</legend>
      {states.map((state) => {
        const on = value.includes(state);
        return (
          <button
            key={state}
            type="button"
            aria-pressed={on}
            onClick={() =>
              onChange(on ? value.filter((item) => item !== state) : [...value, state])
            }
            className={cn(
              "rounded-full border font-mono transition-colors",
              small ? "h-6 px-2 text-xs" : "h-8 px-3 text-[13px]",
              on
                ? "border-brand bg-brand-soft/50 text-fg"
                : cn(
                    "bg-surface text-fg-muted hover:border-line-strong hover:text-fg",
                    invalid ? "border-danger" : "border-line",
                  ),
            )}
          >
            {state}
          </button>
        );
      })}
    </fieldset>
  );
}

/** Up to this many states are shown as pills; more open from a menu with a search. */
const PILLS_UP_TO = 8;
const SEARCH_FROM = 12;

/** A list of states that reads short: "a, b, c y 4 más". */
export function useStateList() {
  const { t } = useTranslation();
  return (states: readonly string[], shown = 3) =>
    states.length <= shown
      ? states.join(", ")
      : t("streams.states.andMore", {
          list: states.slice(0, shown).join(", "),
          count: states.length - shown,
        });
}

/**
 * States to pick from: pills while there are few; with many, a button that names those picked and
 * opens a menu of them all, with a search.
 */
export function StatePills(props: {
  states: string[];
  value: string[];
  onChange: (value: string[]) => void;
  label: string;
  invalid?: boolean;
  small?: boolean;
}) {
  const { t } = useTranslation();
  const list = useStateList();
  const [query, setQuery] = useState("");
  const { states, value, onChange, label, invalid = false, small = false } = props;
  if (states.length <= PILLS_UP_TO) return <Pills {...props} />;
  const shown = states.filter((state) => state.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <DropdownMenu onOpenChange={(open) => !open && setQuery("")}>
      <DropdownMenuTrigger
        aria-label={label}
        aria-invalid={invalid}
        className={cn(
          "inline-flex max-w-full items-center gap-1.5 rounded-lg border bg-surface px-2.5 text-left font-mono transition-colors hover:border-line-strong data-[state=open]:border-line-strong",
          small ? "h-7 text-xs" : "h-9 text-[13px]",
          invalid ? "border-danger" : "border-line",
        )}
      >
        <span className={cn("min-w-0 truncate", value.length === 0 && "font-sans text-fg-subtle")}>
          {value.length > 0 ? list(value) : t("streams.states.pick")}
        </span>
        <IconChevronDown className="size-3.5 shrink-0 text-fg-subtle" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {states.length >= SEARCH_FROM && (
          // Typing goes to the search, not to the menu's jump-to-item.
          // oxlint-disable-next-line jsx-a11y/no-static-element-interactions
          <div className="p-1 pb-1.5" onKeyDown={(event) => event.stopPropagation()}>
            <SearchInput
              value={query}
              onChange={setQuery}
              label={t("streams.states.search")}
              size="sm"
            />
          </div>
        )}
        <div className="max-h-72 overflow-y-auto">
          {shown.map((state) => {
            const on = value.includes(state);
            return (
              <DropdownMenuItem
                key={state}
                // The menu stays open, so several can be picked in a row.
                onSelect={(event) => {
                  event.preventDefault();
                  onChange(on ? value.filter((item) => item !== state) : [...value, state]);
                }}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{state}</span>
                <IconCheck className={cn("size-4 shrink-0 text-brand", !on && "invisible")} />
              </DropdownMenuItem>
            );
          })}
          {shown.length === 0 && (
            <p className="px-2.5 py-2 text-sm text-fg-subtle">{t("streams.states.noMatch")}</p>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Under a field with a value only in some states: a line that names them, which opens into the
 * states to pick from.
 */
function OnlyInNote({
  field,
  states,
  value,
  onChange,
}: {
  field: string;
  states: string[];
  value: string[];
  onChange: (value: string[] | null) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const list = useStateList();
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 text-xs text-fg-subtle">
      {editing ? (
        <>
          <span>{t("streams.regular.onlyIn")}</span>
          <StatePills
            small
            states={states}
            value={value}
            onChange={(next) => onChange(next.length > 0 ? next : null)}
            label={t("streams.regular.onlyInLabel", { name: field })}
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md px-1.5 py-0.5 font-medium text-brand-text hover:bg-brand-soft/40"
          >
            {t("streams.regular.done")}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="rounded-md px-1 py-0.5 text-left transition-colors hover:bg-subtle hover:text-fg"
        >
          {t("streams.regular.onlyInSummary", { states: list(value) })}
        </button>
      )}
      <button
        type="button"
        onClick={() => onChange(null)}
        aria-label={t("streams.regular.onlyInRemove", { name: field })}
        className="grid size-6 place-items-center rounded-md transition-colors hover:bg-subtle hover:text-fg"
      >
        <IconClose className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

/**
 * "Only in" for the common fields: an option in each row's menu, and under a row that has it, the
 * states in which the field has a value. Out of them it is sent as null.
 */
export function useOnlyIn(
  schema: StreamSchema,
  onChange: (schema: StreamSchema) => void,
): RowExtras | undefined {
  const { t } = useTranslation();
  const states = schema.emitter.enabled ? schema.emitter.states.map((state) => state.name) : [];
  if (states.length === 0) return undefined;
  const setStates = (field: ResourceField, list: string[] | null) => {
    const { [field.name]: _gone, ...rest } = schema.fieldStates;
    onChange({ ...schema, fieldStates: list ? { ...rest, [field.name]: list } : rest });
  };
  return {
    menu: (field) =>
      field.name && !(field.name in schema.fieldStates) ? (
        <DropdownMenuItem onSelect={() => setStates(field, [states[0] ?? ""])}>
          {t("streams.regular.onlyInAdd")}
        </DropdownMenuItem>
      ) : null,
    note: (field) => {
      const list = schema.fieldStates[field.name];
      if (!list) return null;
      return (
        <OnlyInNote
          field={field.name}
          states={states}
          value={list}
          onChange={(next) => setStates(field, next)}
        />
      );
    },
  };
}

/** When a notice is sent, and what that needs: states, a condition or a period. */
function TriggerEditor({
  trigger,
  id,
  states,
  values,
  problems,
  leading,
  onChange,
}: {
  trigger: Trigger;
  id: string;
  states: string[];
  values: string[];
  problems: ReadonlySet<NoticeProblem>;
  /** Shown first in its row, such as the notice's name. */
  leading: ReactNode;
  onChange: (trigger: Trigger) => void;
}) {
  const { t } = useTranslation();
  const set = (patch: Partial<Trigger>) => onChange({ ...trigger, ...patch });
  // Moments that need what the source does not have are offered only once it has it.
  const kinds = TRIGGER_KINDS.filter(
    (kind) =>
      kind === trigger.kind ||
      kind === "EVERY" ||
      (kind === "WHEN" ? values.length > 0 : states.length > 0),
  );
  const switchKind = (kind: TriggerKind) =>
    set({
      kind,
      states: trigger.states.length > 0 || states.length === 0 ? trigger.states : [states[0]!],
      condition:
        kind === "WHEN"
          ? (trigger.condition ?? { value: values[0] ?? "", operator: "LT", number: 0 })
          : trigger.condition,
    });
  const condition = trigger.condition;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-3">
        {leading}
        <div className="flex w-60 flex-col gap-1">
          <label htmlFor={`${id}-kind`} className="text-xs text-fg-subtle">
            {t("streams.notices.when")}
          </label>
          <Select
            id={`${id}-kind`}
            value={trigger.kind}
            onValueChange={switchKind}
            options={kinds.map((kind) => ({
              value: kind,
              label: t(`streams.notices.kinds.${kind}`),
            }))}
            className="w-full"
          />
        </div>
        {trigger.kind === "EVERY" && (
          <div className="flex w-32 flex-col gap-1">
            <label htmlFor={`${id}-every`} className="text-xs text-fg-subtle">
              {t("streams.notices.every")}
            </label>
            <NumberInput
              id={`${id}-every`}
              value={trigger.everySeconds}
              onChange={(everySeconds) => set({ everySeconds })}
              min={1}
              max={86_400}
              unit="s"
              invalid={problems.has("every")}
            />
          </div>
        )}
        {trigger.kind === "WHEN" && condition && (
          <div className="flex flex-col gap-1">
            <span className="text-xs text-fg-subtle">{t("streams.notices.condition")}</span>
            <span className="flex items-center gap-1.5">
              <Select
                value={condition.value}
                onValueChange={(value) => set({ condition: { ...condition, value } })}
                options={[condition.value, ...values]
                  .filter((name, i, all) => name && all.indexOf(name) === i)
                  .map((name) => ({ value: name, label: name }))}
                aria-label={t("streams.notices.conditionValue")}
                aria-invalid={problems.has("condition")}
                className="w-36 font-mono"
              />
              <Select
                value={condition.operator}
                onValueChange={(operator) => set({ condition: { ...condition, operator } })}
                options={OPERATORS.map((operator) => ({
                  value: operator,
                  label: OPERATOR_SIGN[operator],
                }))}
                aria-label={t("streams.notices.operator")}
                className="w-16"
              />
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={Number.isNaN(condition.number) ? "" : condition.number}
                onChange={(event) =>
                  set({ condition: { ...condition, number: event.target.valueAsNumber } })
                }
                aria-label={t("streams.notices.conditionNumber")}
                aria-invalid={problems.has("condition")}
                className="w-24 tabular-nums"
              />
            </span>
          </div>
        )}
      </div>
      {(trigger.kind === "ENTER" || trigger.kind === "EXIT") && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-fg-subtle">{t("streams.notices.states")}</span>
          <StatePills
            states={states}
            value={trigger.states}
            onChange={(next) => set({ states: next })}
            label={t("streams.notices.states")}
            invalid={problems.has("states")}
          />
          {problems.has("states") && (
            <span className="text-xs text-danger">{t("streams.notices.errors.states")}</span>
          )}
        </div>
      )}
    </div>
  );
}

/** What a notice's moment reads like: "Al entrar a delivering", "battery < 15", "Cada 120 s". */
function useMoment() {
  const { t } = useTranslation();
  const list = useStateList();
  return (trigger: Trigger) => {
    switch (trigger.kind) {
      case "ENTER":
      case "EXIT":
        return t(`streams.notices.summary.${trigger.kind}`, { states: list(trigger.states) });
      case "WHEN":
        return trigger.condition
          ? t("streams.notices.summary.WHEN", {
              condition: `${trigger.condition.value} ${OPERATOR_SIGN[trigger.condition.operator]} ${trigger.condition.number}`,
            })
          : t("streams.notices.kinds.WHEN");
      default:
        return t("streams.notices.summary.EVERY", { seconds: trigger.everySeconds });
    }
  };
}

/** One notice: folded, a sentence of when it goes; open, everything it has. */
function NoticeCard({
  notice,
  index,
  open,
  onToggle,
  states,
  values,
  problems,
  showErrors,
  resources,
  links,
  onChange,
  onRemove,
}: {
  notice: Notice;
  index: number;
  open: boolean;
  onToggle: () => void;
  states: string[];
  values: string[];
  problems: ReadonlySet<NoticeProblem>;
  showErrors: boolean;
  resources: ResourceSummary[];
  links: readonly LinkOption[];
  onChange: (notice: Notice) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const moment = useMoment();
  const id = `notice-${index}`;
  const failing = problems.size > 0 && (showErrors || !problems.has("name"));
  const nameError =
    (showErrors && problems.has("name") && t("streams.notices.errors.name")) ||
    (problems.has("taken") && t("streams.notices.errors.taken"));

  return (
    <li
      className={cn(
        "flex flex-col rounded-xl bg-surface shadow-card",
        failing && !open && "ring-1 ring-danger/60",
      )}
    >
      <div className="flex items-center gap-2 py-1.5 pr-1.5 pl-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-subtle/60"
        >
          <IconChevronDown
            className={cn(
              "size-4 shrink-0 text-fg-subtle transition-transform",
              !open && "-rotate-90",
            )}
            aria-hidden
          />
          <span className="min-w-0 truncate text-sm text-fg-muted">{moment(notice.trigger)}</span>
          <span className="min-w-0 truncate font-mono text-sm font-semibold">
            {notice.name || t("streams.notices.unnamed")}
          </span>
          {notice.fields.length > 0 && (
            <span className="ml-auto shrink-0 text-xs text-fg-subtle tabular-nums">
              {t("streams.notices.fieldCount", { count: notice.fields.length })}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t("streams.notices.remove", { name: notice.name })}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
        >
          <IconDelete className="size-4" aria-hidden />
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-4 border-t border-line px-4 pt-3 pb-4">
          <TriggerEditor
            trigger={notice.trigger}
            id={id}
            states={states}
            values={values}
            problems={problems}
            leading={
              <div className="flex w-56 flex-col gap-1">
                <label htmlFor={`${id}-name`} className="text-xs text-fg-subtle">
                  {t("streams.notices.name")}
                </label>
                <Input
                  id={`${id}-name`}
                  value={notice.name}
                  onChange={(event) => onChange({ ...notice, name: event.target.value })}
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={Boolean(nameError)}
                  className="font-mono"
                />
                {nameError && <span className="text-xs text-danger">{nameError}</span>}
              </div>
            }
            onChange={(trigger) => onChange({ ...notice, trigger })}
          />
          <div className="flex flex-col gap-2">
            <span className="text-xs text-fg-subtle">{t("streams.notices.ownFields")}</span>
            {notice.fields.length === 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-line py-2 pr-2 pl-4">
                <span className="text-sm text-fg-subtle">{t("streams.notices.noOwnFields")}</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...notice, fields: [newField()] })}
                  className={ADD_BUTTON}
                >
                  <IconPlus className="size-4" aria-hidden />
                  {t("streams.notices.addField")}
                </button>
              </div>
            ) : (
              <FieldsEditor
                fields={notice.fields}
                onChange={(fields) => onChange({ ...notice, fields })}
                idField={null}
                siblings={resources}
                showErrors={showErrors}
                extraGenerators={STREAM_GENERATORS}
                links={links}
              />
            )}
            {problems.has("fields") && (
              <span className="text-xs text-danger">{t("streams.notices.errors.fields")}</span>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Events sent at moments besides the regular ones, such as an order delivered or a battery low.
 * Folded while there are none; once there are, events say which they are in the type field.
 */
export function Notices({
  schema,
  onChange,
  showErrors,
  resources,
  links,
}: {
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
  resources: ResourceSummary[];
  links: readonly LinkOption[];
}) {
  const { t } = useTranslation();
  const { notices, emitter } = schema;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const problems = eventProblems(schema);
  const states = emitter.enabled ? emitter.states.map((state) => state.name).filter(Boolean) : [];
  const values = emitter.enabled ? emitter.state.map((value) => value.name).filter(Boolean) : [];
  const setNotices = (next: Notice[]) => onChange({ ...schema, notices: next });
  // Many notices get a search by name.
  const [query, setQuery] = useState("");
  const filter = notices.length >= SEARCH_FROM ? query.trim().toLowerCase() : "";

  const add = () => {
    setNotices([...notices, newNotice(notices, emitter)]);
    setOpenIndex(notices.length);
    setQuery("");
  };

  return (
    <Group
      title={t("streams.notices.title")}
      help={t("streams.notices.help")}
      count={notices.length}
      defaultOpen={notices.length > 0}
      action={
        <button type="button" onClick={add} className={ADD_BUTTON}>
          <IconPlus className="size-4" aria-hidden />
          {t("streams.notices.add")}
        </button>
      }
    >
      {notices.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">
          {t("streams.notices.empty")}
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {notices.length >= SEARCH_FROM && (
            <SearchInput
              value={query}
              onChange={setQuery}
              label={t("streams.notices.search")}
              size="sm"
              className="max-w-xs"
            />
          )}
          <ul className="flex flex-col gap-2">
            {notices.map((notice, index) =>
              filter && !notice.name.toLowerCase().includes(filter) ? null : (
                <NoticeCard
                  // Notices are edited in place and never reordered.
                  // oxlint-disable-next-line react/no-array-index-key
                  key={index}
                  notice={notice}
                  index={index}
                  open={openIndex === index}
                  onToggle={() => setOpenIndex((current) => (current === index ? null : index))}
                  states={states}
                  values={values}
                  problems={problems.each[index] ?? new Set()}
                  showErrors={showErrors}
                  resources={resources}
                  links={links}
                  onChange={(next) =>
                    setNotices(notices.map((item, at) => (at === index ? next : item)))
                  }
                  onRemove={() => {
                    setNotices(notices.filter((_, at) => at !== index));
                    setOpenIndex(null);
                  }}
                />
              ),
            )}
          </ul>
          {/* How events tell each other apart: their field and the regular events' name. */}
          <div className="flex flex-wrap items-start gap-x-5 gap-y-2 text-sm text-fg-muted">
            <label className="flex items-center gap-2">
              {t("streams.notices.typeField")}
              <Input
                value={schema.typeField}
                onChange={(event) => onChange({ ...schema, typeField: event.target.value })}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={problems.typeField}
                className="h-8 w-28 font-mono"
              />
            </label>
            <label className="flex items-center gap-2">
              {t("streams.notices.eventName")}
              <Input
                value={schema.eventName}
                onChange={(event) => onChange({ ...schema, eventName: event.target.value })}
                spellCheck={false}
                autoComplete="off"
                aria-invalid={problems.eventName}
                className="h-8 w-32 font-mono"
              />
            </label>
            {(problems.typeField || problems.eventName) && (
              <span className="w-full text-xs text-danger">
                {problems.typeField
                  ? t("streams.notices.errors.typeField")
                  : t("streams.notices.errors.eventName")}
              </span>
            )}
          </div>
        </div>
      )}
    </Group>
  );
}
