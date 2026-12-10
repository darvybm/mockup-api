import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  IconArrowRight,
  IconChevronDown,
  IconClose,
  IconDelete,
  IconPlus,
  TabSettings,
} from "@/components/icons";
import { SearchInput } from "@/components/ui/SearchInput";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import type { StreamSchema } from "./api";
import { useStateList } from "./use-state-list";
import { Group } from "./StreamGroup";
import {
  MAX_STATES,
  newState,
  statesProblems,
  type SourceState,
  type StateProblem,
} from "./stream-events";

/** A small label over its control. */
function Cell({
  label,
  htmlFor,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={htmlFor} className="text-xs text-fg-subtle">
        {label}
      </label>
      {children}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

const ICON_BUTTON =
  "grid size-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle";
const ADD_BUTTON =
  "inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-brand-text transition-colors hover:bg-brand-soft/40";

/**
 * One state: its name, how many sources start in it and how long they stay, and where they go
 * next. Live values held while in it fold away under the settings button.
 */
function StateCard({
  state,
  index,
  names,
  values,
  problems,
  showErrors,
  folded,
  onToggle,
  onChange,
  onRemove,
}: {
  state: SourceState;
  index: number;
  /** Every state's name, for where this one goes next. */
  names: string[];
  /** The source's live values, which a state can hold. */
  values: string[];
  problems: ReadonlySet<StateProblem>;
  showErrors: boolean;
  /** With many states, each folds into a line until it is opened; null while they do not. */
  folded: boolean | null;
  onToggle: () => void;
  onChange: (state: SourceState) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const list = useStateList();
  const [open, setOpen] = useState(state.hold.length > 0);
  const id = `source-state-${index}`;
  const set = (patch: Partial<SourceState>) => onChange({ ...state, ...patch });
  const error = (problem: StateProblem) =>
    (showErrors || problem !== "name") && problems.has(problem)
      ? t(`streams.states.errors.${problem}`)
      : undefined;
  const others = names.filter((name) => name !== state.name && name.trim());
  const unused = others.filter((name) => !state.next.some((next) => next.to === name));
  const setNext = (at: number, patch: Partial<SourceState["next"][number]>) =>
    set({ next: state.next.map((next, i) => (i === at ? { ...next, ...patch } : next)) });
  const holdable = values.filter((value) => !state.hold.some((hold) => hold.value === value));

  const removeButton = (
    <button
      type="button"
      onClick={onRemove}
      aria-label={t("streams.states.remove", { name: state.name })}
      className={cn(ICON_BUTTON, "hover:text-danger")}
    >
      <IconDelete className="size-4" aria-hidden />
    </button>
  );
  const foldButton = folded !== null && (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={!folded}
      aria-label={t("streams.states.fold", { name: state.name })}
      className={cn(ICON_BUTTON, "hover:text-fg")}
    >
      <IconChevronDown
        className={cn("size-4 transition-transform", folded && "-rotate-90")}
        aria-hidden
      />
    </button>
  );

  if (folded) {
    const failing = problems.size > 0 && (showErrors || !problems.has("name"));
    return (
      <li
        className={cn(
          "flex items-center gap-1 rounded-xl bg-surface py-1 pr-1 pl-1 shadow-card",
          failing && "ring-1 ring-danger/60",
        )}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={false}
          className="flex min-w-0 flex-1 items-center gap-4 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-subtle/60"
        >
          <IconChevronDown className="size-4 shrink-0 -rotate-90 text-fg-subtle" aria-hidden />
          <span className="w-36 shrink-0 truncate font-mono font-semibold">
            {state.name || t("streams.notices.unnamed")}
          </span>
          <span className="w-12 shrink-0 text-fg-muted tabular-nums">{state.startPercent}%</span>
          <span className="w-24 shrink-0 text-fg-muted tabular-nums">
            {state.minMinutes}–{state.maxMinutes} min
          </span>
          <span className="min-w-0 flex-1 truncate text-fg-muted">
            {state.next.length > 0
              ? `→ ${list(state.next.map((next) => next.to))}`
              : t("streams.states.staysForGood")}
          </span>
          {state.silent && (
            <span className="shrink-0 text-xs text-fg-subtle">
              {t("streams.states.silentShort")}
            </span>
          )}
        </button>
        {removeButton}
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-3 rounded-xl bg-surface px-4 py-3 shadow-card">
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[minmax(0,1.4fr)_7rem_minmax(0,1.3fr)_auto]">
        <Cell
          label={t("streams.states.name")}
          htmlFor={`${id}-name`}
          error={error("name") ?? error("taken")}
          className="col-span-2 sm:col-span-1"
        >
          <Input
            id={`${id}-name`}
            value={state.name}
            onChange={(event) => set({ name: event.target.value })}
            spellCheck={false}
            autoComplete="off"
            aria-invalid={problems.has("name") || problems.has("taken")}
            className="font-mono"
          />
        </Cell>
        <Cell label={t("streams.states.start")} htmlFor={`${id}-start`}>
          <NumberInput
            id={`${id}-start`}
            value={state.startPercent}
            onChange={(startPercent) => set({ startPercent })}
            min={0}
            max={100}
            unit="%"
            invalid={false}
          />
        </Cell>
        <Cell label={t("streams.states.stays")} htmlFor={`${id}-min`} error={error("duration")}>
          <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
            <NumberInput
              id={`${id}-min`}
              value={state.minMinutes}
              onChange={(minMinutes) => set({ minMinutes })}
              min={1}
              max={10_080}
              invalid={problems.has("duration")}
            />
            <span className="text-xs text-fg-subtle">{t("streams.emitter.to")}</span>
            <NumberInput
              id={`${id}-max`}
              value={state.maxMinutes}
              onChange={(maxMinutes) => set({ maxMinutes })}
              min={1}
              max={10_080}
              unit="min"
              invalid={problems.has("duration")}
            />
          </span>
        </Cell>
        <span className="col-span-2 flex items-center justify-end gap-0.5 self-end sm:col-span-1">
          {values.length > 0 && (
            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              aria-expanded={open}
              aria-label={t("streams.states.hold")}
              title={t("streams.states.hold")}
              className={cn(ICON_BUTTON, open ? "text-fg" : "hover:text-fg")}
            >
              <TabSettings className="size-4" aria-hidden />
            </button>
          )}
          {removeButton}
          {foldButton}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
          <IconArrowRight className="size-3.5" aria-hidden />
          {t("streams.states.then")}
        </span>
        {state.next.length === 0 && (
          <span className="text-sm text-fg-muted">{t("streams.states.staysForGood")}</span>
        )}
        {state.next.map((next, at) => (
          <span
            // Destinations are edited in place and never reordered.
            // oxlint-disable-next-line react/no-array-index-key
            key={at}
            className="flex items-center gap-1 rounded-lg bg-subtle/60 py-0.5 pr-0.5 pl-1"
          >
            <Select
              size="sm"
              value={next.to}
              onValueChange={(to) => setNext(at, { to })}
              options={[next.to, ...unused]
                .filter((name, i, all) => name && all.indexOf(name) === i)
                .map((name) => ({ value: name, label: name }))}
              aria-label={t("streams.states.then")}
              aria-invalid={!names.includes(next.to)}
              className="w-36 font-mono"
            />
            {/* The weight only matters once there is a choice. */}
            {state.next.length > 1 && (
              <span className="flex items-center gap-1.5" title={t("streams.states.weight")}>
                <label htmlFor={`${id}-weight-${at}`} className="text-xs text-fg-subtle">
                  {t("streams.states.weightShort")}
                </label>
                <span className="w-16">
                  <NumberInput
                    id={`${id}-weight-${at}`}
                    value={next.weight}
                    onChange={(weight) => setNext(at, { weight })}
                    min={1}
                    max={100}
                    invalid={!(next.weight >= 1)}
                  />
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={() => set({ next: state.next.filter((_, i) => i !== at) })}
              aria-label={t("streams.states.removeNext", { name: next.to })}
              className="grid size-7 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconClose className="size-3.5" aria-hidden />
            </button>
          </span>
        ))}
        {unused.length > 0 && (
          <button
            type="button"
            onClick={() => set({ next: [...state.next, { to: unused[0] ?? "", weight: 1 }] })}
            className={ADD_BUTTON}
          >
            <IconPlus className="size-4" aria-hidden />
            {t("streams.states.addNext")}
          </button>
        )}
        <label className="ml-auto flex items-center gap-2 text-xs text-fg-muted">
          <Switch checked={state.silent} onCheckedChange={(silent) => set({ silent })} />
          {t("streams.states.silent")}
        </label>
        {error("next") && <span className="w-full text-xs text-danger">{error("next")}</span>}
      </div>

      {open && values.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <span className="text-xs text-fg-subtle">{t("streams.states.holdHelp")}</span>
          {state.hold.map((hold, at) => (
            <span
              // oxlint-disable-next-line react/no-array-index-key
              key={at}
              className="flex items-center gap-2"
            >
              <Select
                size="sm"
                value={hold.value}
                onValueChange={(value) =>
                  set({
                    hold: state.hold.map((item, i) => (i === at ? { ...item, value } : item)),
                  })
                }
                options={[hold.value, ...holdable]
                  .filter((name, i, all) => name && all.indexOf(name) === i)
                  .map((name) => ({ value: name, label: name }))}
                aria-label={t("streams.states.holdValue")}
                className="w-40 font-mono"
              />
              <span className="text-sm text-fg-subtle">=</span>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={Number.isNaN(hold.to) ? "" : hold.to}
                onChange={(event) =>
                  set({
                    hold: state.hold.map((item, i) =>
                      i === at ? { ...item, to: event.target.valueAsNumber } : item,
                    ),
                  })
                }
                aria-label={t("streams.states.holdTo", { name: hold.value })}
                aria-invalid={!Number.isFinite(hold.to)}
                className="w-28 tabular-nums"
              />
              <button
                type="button"
                onClick={() => set({ hold: state.hold.filter((_, i) => i !== at) })}
                aria-label={t("streams.states.removeHold", { name: hold.value })}
                className="grid size-8 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              >
                <IconClose className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
          {holdable.length > 0 && (
            <button
              type="button"
              onClick={() => set({ hold: [...state.hold, { value: holdable[0] ?? "", to: 0 }] })}
              className={cn(ADD_BUTTON, "self-start")}
            >
              <IconPlus className="size-4" aria-hidden />
              {t("streams.states.addHold")}
            </button>
          )}
          {error("hold") && <span className="text-xs text-danger">{error("hold")}</span>}
        </div>
      )}
    </li>
  );
}

/** Past this many states they fold into lines; from this many they get a search. */
const COMPACT_FROM = 6;
const SEARCH_FROM = 12;

/**
 * The states a stream's sources move between, such as driving, parked and offline. An advanced
 * group: folded while it has none, so most streams never see more than its title.
 */
export function SourceStates({
  schema,
  onChange,
  showErrors,
}: {
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const { emitter } = schema;
  const { states } = emitter;
  const problems = statesProblems(emitter);
  const setStates = (next: SourceState[]) =>
    onChange({ ...schema, emitter: { ...emitter, states: next } });
  const total = states.reduce((sum, state) => sum + (state.startPercent || 0), 0);
  // Many states fold into lines, one open at a time, and get a search by name.
  const compact = states.length > COMPACT_FROM;
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const filter = states.length >= SEARCH_FROM ? query.trim().toLowerCase() : "";
  const full = states.length >= MAX_STATES;
  const add = () => {
    setStates([...states, newState(states)]);
    setOpenIndex(states.length);
    setQuery("");
  };

  return (
    <Group
      title={t("streams.states.title")}
      help={t("streams.states.help")}
      count={states.length}
      defaultOpen={states.length > 0}
      action={
        <button
          type="button"
          onClick={add}
          disabled={full}
          title={full ? t("streams.states.full", { max: MAX_STATES }) : undefined}
          className={cn(ADD_BUTTON, "disabled:cursor-not-allowed disabled:opacity-50")}
        >
          <IconPlus className="size-4" aria-hidden />
          {t("streams.states.add")}
        </button>
      }
    >
      {states.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">
          {t("streams.states.empty")}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {states.length >= SEARCH_FROM && (
            <SearchInput
              value={query}
              onChange={setQuery}
              label={t("streams.states.search")}
              size="sm"
              className="max-w-xs"
            />
          )}
          <ul className="flex flex-col gap-2">
            {states.map((state, index) =>
              filter && !state.name.toLowerCase().includes(filter) ? null : (
                <StateCard
                  // States are edited in place and never reordered.
                  // oxlint-disable-next-line react/no-array-index-key
                  key={index}
                  state={state}
                  index={index}
                  names={states.map((item) => item.name)}
                  values={emitter.state.map((value) => value.name)}
                  problems={problems.each[index] ?? new Set()}
                  showErrors={showErrors}
                  folded={compact ? openIndex !== index : null}
                  onToggle={() => setOpenIndex((current) => (current === index ? null : index))}
                  onChange={(next) =>
                    setStates(states.map((item, at) => (at === index ? next : item)))
                  }
                  onRemove={() => {
                    setStates(states.filter((_, at) => at !== index));
                    setOpenIndex(null);
                  }}
                />
              ),
            )}
          </ul>
          {problems.starts && (
            <span className="text-xs text-danger">
              {t("streams.states.errors.starts", { total })}
            </span>
          )}
        </div>
      )}
    </Group>
  );
}
