import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconDelete,
  IconPlus,
  IconRefresh,
  IconReplay,
  IconTemplate,
  IconViewList,
  NavResources,
  NavStreams,
  TabSettings,
  TabSource,
} from "@/components/icons";
import { isIconKey } from "@/components/icons/catalog";
import { HelpHint } from "@/components/ui/HelpHint";
import { LiveBars } from "@/components/ui/LiveBars";
import { toast } from "@/components/ui/toast";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Sparkline } from "@/components/ui/Sparkline";
import { IconPicker } from "@/features/projects/AppearancePickers";
import { useResources } from "@/features/resources/api";
import { FieldsEditor } from "@/features/resources/FieldsEditor";
import { TemplateEditor } from "@/features/resources/TemplateEditor";
import type { ResourceField } from "@/features/resources/resource-fields";
import { cn } from "@/lib/cn";

import { useStreamSources, type StreamSchema } from "./api";
import { SourcesDialog } from "./SourcesDialog";
import { Group } from "./StreamGroup";
import { SourceStates } from "./SourceStates";
import { followSource } from "./stream-events";
import {
  emitterProblems,
  MAX_SOURCES,
  newStateValue,
  pinnedOf,
  sourceId,
  sourceSeed,
  startsOwn,
  STATE_CHANGES,
  stateSeries,
  type StateChange,
  type StateProblem,
  type StateValue,
  type StreamEmitter,
} from "./stream-emitter";
import {
  brokenLinks,
  renamedIn,
  renameLinks,
  sentAs,
  tidyPinned,
  unlinkAll,
  type LinkKind,
} from "./source-links";
import { fromStateTemplate, toStateTemplate } from "./state-template";
import { NUMBER } from "./stream-format";

/** What a state template can get wrong, each with its message. */
const STATE_TEMPLATE_ERRORS = [
  "entry",
  "key",
  "change",
  "range",
  "start",
  "number",
  "whole",
  "unit",
] as const;
type StateTemplateError = (typeof STATE_TEMPLATE_ERRORS)[number];
const templateErrorOf = (detail: string | null | undefined): StateTemplateError =>
  STATE_TEMPLATE_ERRORS.find((error) => error === detail) ?? "entry";

/** The issues of a state template, none when it reads well. */
const stateCheck = (text: string) => {
  const parsed = fromStateTemplate(text);
  return parsed.ok ? [] : parsed.issues;
};

/** The shape of each way a value changes, as heights from 0 to 1, drawn like an icon. */
const CHANGE_SHAPES: Record<StateChange, readonly number[]> = {
  STEADY: [0.5, 0.5],
  WAVE: [0.5, 0.85, 0.95, 0.6, 0.2, 0.08, 0.3, 0.5],
  DRIFT: [0.4, 0.55, 0.45, 0.7, 0.6, 0.85, 0.75],
  DOWN: [0.9, 0.1],
  UP: [0.1, 0.9],
  CYCLE: [0.1, 0.9, 0.1, 0.9],
};

function ChangeShape({ change, className }: { change: StateChange; className: string }) {
  const values = CHANGE_SHAPES[change];
  const points = values.map((value, index) => {
    // A cycle drops straight down: each fall shares its x with the peak before it.
    const x =
      change === "CYCLE" ? [0, 12, 12, 24][index] : (index * 24) / Math.max(values.length - 1, 1);
    return `${x},${14 - value * 12}`;
  });
  return (
    <svg viewBox="0 0 24 16" aria-hidden className={className}>
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** A small label over its control, and the control's error under it. */
function Slot({
  label,
  htmlFor,
  error,
  help,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string | undefined;
  /** Shown behind a "?" next to the label. */
  help?: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      {/* A fixed height, so a "?" does not push its control below those of other labels. */}
      <span className="flex h-4 items-center gap-1">
        <label htmlFor={htmlFor} className="text-xs text-fg-subtle">
          {label}
        </label>
        {help && <HelpHint label={t("streams.chaos.about", { name: label })}>{help}</HelpHint>}
      </span>
      {children}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

/** The unit after each change's amount. */
const AMOUNT_SUFFIX = {
  WAVE: "±",
  DRIFT: "/min",
  DOWN: "/h",
  UP: "/h",
  CYCLE: "/h",
} as const;

/**
 * How a live value is laid out: stacked when narrow; otherwise its name and how it varies on top,
 * and its range, amount and start below.
 */
const STATE_GRID = "grid grid-cols-2 items-start gap-3 @[34rem]:grid-cols-6";

/** A decimal number with a short suffix on the right, such as "/h". */
function Decimal({
  id,
  value,
  onChange,
  suffix,
  invalid,
  label,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  invalid: boolean;
  label?: string;
}) {
  return (
    <span className="relative block">
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        step="any"
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        aria-label={label}
        aria-invalid={invalid}
        className={cn("tabular-nums", suffix && "pr-10")}
      />
      {suffix && (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-fg-subtle">
          {suffix}
        </span>
      )}
    </span>
  );
}

/** A cell's label, over it. */
const CellLabel = ({ children }: { children: string }) => (
  <span aria-hidden className="mb-1 block text-xs text-fg-subtle">
    {children}
  </span>
);

/** An error under a cell. */
const CellError = ({ children }: { children: string | undefined }) =>
  children ? <span className="mt-1 block text-xs text-danger">{children}</span> : null;

/** Two numbers read as "from … to …", such as a range. */
function Between({
  min,
  max,
  onChange,
  labels,
  invalid,
  suffix,
}: {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
  labels: [string, string];
  invalid: boolean;
  suffix?: string | undefined;
}) {
  const { t } = useTranslation();
  return (
    <span className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1">
      <Decimal
        value={min}
        onChange={(next) => onChange(next, max)}
        label={labels[0]}
        invalid={invalid}
      />
      <span className="text-xs text-fg-subtle">{t("streams.emitter.to")}</span>
      <Decimal
        value={max}
        onChange={(next) => onChange(min, next)}
        label={labels[1]}
        invalid={invalid}
        suffix={suffix}
      />
    </span>
  );
}

/**
 * One value each source reports and changes over time: its name, its range, how it varies, by
 * how much and how often, and where it starts. Its unit and decimals fold away under "More".
 */
function StateRow({
  value,
  index,
  problems,
  showErrors,
  onChange,
  onRemove,
}: {
  value: StateValue;
  index: number;
  problems: ReadonlySet<string>;
  showErrors: boolean;
  onChange: (value: StateValue) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = `state-${index}`;
  const set = (patch: Partial<StateValue>) => onChange({ ...value, ...patch });
  const error = (problem: StateProblem) =>
    (showErrors || problem !== "name") && problems.has(problem)
      ? t(`streams.emitter.errors.${problem}`)
      : undefined;
  const unit = value.unit ?? undefined;

  return (
    <li className="flex flex-col gap-3 rounded-xl bg-surface px-4 py-3 shadow-card">
      <div className={STATE_GRID}>
        <div className="col-span-2 @[34rem]:order-1 @[34rem]:col-span-3">
          <CellLabel>{t("streams.emitter.stateName")}</CellLabel>
          <Input
            id={`${id}-name`}
            value={value.name}
            onChange={(event) => set({ name: event.target.value })}
            spellCheck={false}
            autoComplete="off"
            aria-label={t("streams.emitter.stateName")}
            aria-invalid={problems.has("name") || problems.has("taken")}
            className="font-mono"
          />
          <CellError>{error("name") ?? error("taken")}</CellError>
        </div>
        <div className="col-span-2 @[34rem]:order-4 @[34rem]:col-span-2">
          <CellLabel>{t("streams.emitter.range")}</CellLabel>
          <Between
            min={value.floor}
            max={value.ceiling}
            onChange={(floor, ceiling) => set({ floor, ceiling })}
            labels={[t("streams.emitter.rangeMin"), t("streams.emitter.rangeMax")]}
            invalid={problems.has("range")}
            suffix={unit}
          />
          <CellError>{error("range")}</CellError>
        </div>
        <div className="col-span-2 @[34rem]:order-2 @[34rem]:col-span-2">
          <CellLabel>{t("streams.emitter.change")}</CellLabel>
          <span className="flex items-center gap-2">
            <ChangeShape change={value.change} className="h-4 w-6 shrink-0 text-brand" />
            <Select
              id={`${id}-change`}
              value={value.change}
              onValueChange={(change) => set({ change })}
              options={STATE_CHANGES.map((change) => ({
                value: change,
                label: t(`streams.emitter.changes.${change}`),
              }))}
              aria-label={t("streams.emitter.change")}
              className="w-full"
            />
          </span>
        </div>
        <div className="col-span-2 @[34rem]:order-5 @[34rem]:col-span-2">
          <CellLabel>{t("streams.emitter.amountAndPeriod")}</CellLabel>
          {value.change === "STEADY" ? (
            <span className="flex h-9 items-center px-3 text-sm text-fg-subtle">—</span>
          ) : (
            <span className={cn("grid gap-1", value.change === "WAVE" && "grid-cols-2")}>
              <Decimal
                value={value.amount}
                onChange={(amount) => set({ amount })}
                suffix={AMOUNT_SUFFIX[value.change]}
                label={t(`streams.emitter.amounts.${value.change}`)}
                invalid={problems.has("amount")}
              />
              {value.change === "WAVE" && (
                <NumberInput
                  id={`${id}-period`}
                  value={value.periodMinutes}
                  onChange={(periodMinutes) => set({ periodMinutes })}
                  min={1}
                  max={1440}
                  unit="min"
                  invalid={problems.has("period")}
                />
              )}
            </span>
          )}
          <CellError>{error("amount") ?? error("period")}</CellError>
        </div>
        <div className="col-span-2 @[34rem]:order-6 @[34rem]:col-span-2">
          <CellLabel>{t("streams.emitter.startAt")}</CellLabel>
          {startsOwn(value) ? (
            <span className="flex items-center gap-1">
              <span className="min-w-0 flex-1">
                <Between
                  min={value.startMin}
                  max={value.startMax}
                  onChange={(startMin, startMax) => set({ startMin, startMax })}
                  labels={[t("streams.emitter.startMin"), t("streams.emitter.startMax")]}
                  invalid={problems.has("start")}
                />
              </span>
              <button
                type="button"
                onClick={() => set({ startMin: null, startMax: null })}
                aria-label={t("streams.emitter.startBackToRandom")}
                title={t("streams.emitter.startBackToRandom")}
                className="grid size-6 shrink-0 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              >
                <IconClose className="size-3.5" aria-hidden />
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => set({ startMin: value.floor, startMax: value.ceiling })}
              title={t("streams.emitter.startOwn")}
              className="flex h-9 w-full items-center rounded-lg border border-dashed border-line px-3 text-left text-sm text-fg-muted transition-colors hover:border-line-strong hover:text-fg"
            >
              <span className="truncate">{t("streams.emitter.startRandom")}</span>
            </button>
          )}
          <CellError>{error("start")}</CellError>
        </div>
        <span className="col-span-2 flex items-center justify-end gap-0.5 self-end @[34rem]:order-3 @[34rem]:col-span-1">
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            aria-label={t("streams.emitter.more")}
            title={t("streams.emitter.more")}
            className={cn(
              "grid size-9 place-items-center rounded-lg transition-colors hover:bg-subtle",
              open ? "text-fg" : "text-fg-subtle hover:text-fg",
            )}
          >
            <TabSettings className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={t("streams.emitter.removeState", { name: value.name })}
            className="grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
          >
            <IconDelete className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      {open && (
        <div className="flex flex-wrap items-start gap-3 border-t border-line pt-3">
          <Slot label={t("streams.emitter.unit")} htmlFor={`${id}-unit`} className="w-24">
            <Input
              id={`${id}-unit`}
              value={value.unit ?? ""}
              maxLength={12}
              onChange={(event) => set({ unit: event.target.value || null })}
            />
          </Slot>
          <Slot label={t("streams.emitter.decimals")} htmlFor={`${id}-decimals`} className="w-24">
            <NumberInput
              id={`${id}-decimals`}
              value={value.decimals}
              onChange={(decimals) => set({ decimals })}
              min={0}
              max={6}
              invalid={false}
            />
          </Slot>
        </div>
      )}
    </li>
  );
}

/** How many sources a stream starts with when it begins to use them. */
const FIRST_SOURCES = 10;

/**
 * One source as it would be: its id, its traits as the server makes them, and how each state
 * value moves over the next two hours. Arrows go through the sources; "Generate others" draws
 * new traits.
 */
/** Whether something of the source goes in the event, and under which names. */
function SentTag({
  sent,
  kind,
  name,
}: {
  sent: Map<string, string[]>;
  kind: LinkKind;
  name?: string;
}) {
  const { t } = useTranslation();
  const paths = sent.get(`${kind}:${name ?? ""}`) ?? [];
  return paths.length > 0 ? (
    <span className="truncate text-[11px] text-brand-text">
      {t("streams.emitter.sentAs", { names: paths.join(", ") })}
    </span>
  ) : (
    <span className="text-[11px] text-fg-subtle">{t("streams.emitter.notSent")}</span>
  );
}

function SourcePreview({
  projectId,
  emitter,
  count,
  fields,
  onReseed,
}: {
  projectId: string;
  emitter: StreamEmitter;
  count: number;
  /** The event's fields, to tell what of the source each one sends. */
  fields: ResourceField[];
  /** Draws every source again, keeping what was set by hand. */
  onReseed: () => void;
}) {
  const { t } = useTranslation();
  const sent = sentAs(fields);
  const [index, setIndex] = useState(0);
  const total = Math.max(1, Math.min(count, 1000));
  const at = Math.min(index, total - 1);
  const seed = sourceSeed(at, emitter.seed);
  const pinned = pinnedOf(emitter, at);
  // The source as the stream makes it, from the same draw, with what was set by hand.
  const source = useStreamSources(
    projectId,
    { emitter, entityCount: total, page: at, size: 1 },
    emitter.traits.length > 0,
  );
  const traitValues = source.data?.content[0]?.values ?? {};

  return (
    <aside className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-fg">{t("streams.emitter.oneSource")}</span>
        <span className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setIndex((at + total - 1) % total)}
            disabled={total < 2}
            aria-label={t("streams.emitter.previous")}
            className="grid size-7 place-items-center rounded-md text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-40"
          >
            <IconChevronLeft className="size-4" aria-hidden />
          </button>
          <span className="min-w-20 text-center font-mono text-sm font-medium">
            {sourceId(emitter, at)}
          </span>
          <button
            type="button"
            onClick={() => setIndex((at + 1) % total)}
            disabled={total < 2}
            aria-label={t("streams.emitter.next")}
            className="grid size-7 place-items-center rounded-md text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-40"
          >
            <IconChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      </div>

      <div className="-mt-2 flex justify-end">
        <SentTag sent={sent} kind="id" />
      </div>

      {emitter.traits.length > 0 && (
        <dl className="flex flex-col gap-1.5 border-t border-line pt-4">
          {emitter.traits.map((trait) => (
            <div key={trait.name} className="flex items-baseline justify-between gap-3 text-sm">
              <dt className="flex min-w-0 flex-col">
                <span className="font-mono text-xs text-fg-subtle">{trait.name}</span>
                <SentTag sent={sent} kind="trait" name={trait.name} />
              </dt>
              <dd className="truncate font-medium">
                {trait.name in traitValues ? String(traitValues[trait.name]) : "…"}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {emitter.state.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          {emitter.state.map((value, position) => {
            const series = stateSeries(value, seed, pinned[value.name]);
            const unit = value.unit ? ` ${value.unit}` : "";
            return (
              <div
                // State names may repeat while being typed.
                // oxlint-disable-next-line react/no-array-index-key
                key={position}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-mono text-xs text-fg-subtle">{value.name}</span>
                  <span className="text-sm font-semibold tabular-nums">
                    {NUMBER.format(series[0] ?? 0)}
                    {unit}
                  </span>
                </span>
                <Sparkline
                  values={series}
                  labels={series.map((_, point) =>
                    t("streams.emitter.inMinutes", { count: point * 2 }),
                  )}
                  formatValue={(number) => `${NUMBER.format(number)}${unit}`}
                  label={t("streams.emitter.stateChart", { name: value.name })}
                  width={132}
                  height={32}
                  scale="range"
                />
                <span className="basis-full">
                  <SentTag sent={sent} kind="state" name={value.name} />
                </span>
              </div>
            );
          })}
          <span className="text-right text-[11px] text-fg-subtle">
            {t("streams.emitter.nextHours")}
          </span>
        </div>
      )}

      {emitter.traits.length === 0 && emitter.state.length === 0 && (
        <p className="text-sm text-fg-subtle">{t("streams.emitter.emptyPreview")}</p>
      )}

      {(emitter.traits.length > 0 || emitter.state.length > 0) && (
        <button
          type="button"
          onClick={onReseed}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <IconRefresh className="size-3.5" aria-hidden />
          {t("streams.emitter.generateOthers")}
        </button>
      )}
    </aside>
  );
}

/**
 * What sends a stream's events: what kind of thing each source is and how many there are, its
 * traits, which never change, and its state, which moves over time. On the side, one source as
 * it would be.
 */
/** Three sources is enough to show many. */
const FLOW_ROWS = [0, 1, 2];

/** From each of the three to the stream: straight runs joined by soft corners into one line. */
const FLOW_PATHS = [
  "M0 18 H16 Q24 18 24 26 V56 Q24 64 32 64 H48",
  "M0 64 H48",
  "M0 110 H16 Q24 110 24 102 V72 Q24 64 32 64 H48",
];

/**
 * A picture of where events come from: a few devices or records, and how many more, each sending
 * its events into the one stream.
 */
function SourcesFlow({
  labels,
  more,
  icon: Icon,
}: {
  labels: readonly string[];
  more?: string;
  icon: typeof TabSource;
}) {
  const { t } = useTranslation();
  return (
    <div aria-hidden className="hidden shrink-0 items-center pb-6 md:flex">
      <div className="flex items-center">
        <div className="relative flex flex-col gap-2.5">
          {labels.map((label) => (
            <span
              key={label}
              className="flex h-9 w-32 items-center gap-2 rounded-lg border border-line bg-surface pr-2.5 pl-1.5 shadow-xs"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-subtle text-fg-muted">
                <Icon className="size-3.5" />
              </span>
              <span className="truncate font-mono text-xs text-fg">{label}</span>
            </span>
          ))}
          {more && (
            <span className="absolute top-full left-1.5 mt-2 font-mono text-[11px] text-fg-subtle">
              {more}
            </span>
          )}
        </div>
        <svg viewBox="0 0 48 128" className="h-32 w-12 shrink-0 text-line-strong">
          {FLOW_PATHS.map((path) => (
            <path key={path} d={path} fill="none" stroke="currentColor" strokeWidth="1.25" />
          ))}
          <g className="text-brand motion-safe:animate-dash-flow motion-reduce:hidden">
            {FLOW_PATHS.map((path) => (
              <path
                key={path}
                d={path}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeDasharray="2 6"
                strokeLinecap="round"
              />
            ))}
          </g>
        </svg>
        <span className="flex h-11 items-center gap-2.5 rounded-xl border border-brand/30 bg-surface pr-3.5 pl-2 shadow-card">
          <span className="grid size-7 place-items-center rounded-lg bg-brand-soft text-brand-text">
            <NavStreams className="size-4" />
          </span>
          <span className="text-sm font-medium">{t("streams.emitter.flowEvents")}</span>
          <LiveBars tone="brand" />
        </span>
      </div>
    </div>
  );
}

export function EmitterTab({
  projectId,
  schema,
  onChange,
  showErrors,
  onShowEvents,
  onBlockingChange,
}: {
  /** Opens the events tab, where a broken link is fixed. */
  onShowEvents: () => void;
  /** Told whether the state template has errors, so saving waits for them to be fixed. */
  onBlockingChange: (blocking: boolean) => void;
  projectId: string;
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const resources = useResources(projectId).data ?? [];
  const { emitter, entityCount } = schema;
  const [sourcesOpen, setSourcesOpen] = useState(false);
  // What was set by hand for a source follows its traits and live values when they change.
  // Event types and states follow renamed states, live values and traits.
  const change = (next: StreamSchema) =>
    onChange(followSource(schema, { ...next, emitter: tidyPinned(emitter, next.emitter) }));

  // The state in two views, as traits: rows, or a template to type.
  const [stateView, setStateView] = useState<"visual" | "template">("visual");
  const [stateText, setStateText] = useState({ text: "", source: emitter.state });
  if (stateView === "template" && stateText.source !== emitter.state) {
    setStateText({ text: toStateTemplate(emitter.state), source: emitter.state });
  }
  const stateIssues = stateView === "template" ? stateCheck(stateText.text) : [];
  const stateBlocking = stateIssues.length > 0;
  useEffect(() => onBlockingChange(stateBlocking), [stateBlocking, onBlockingChange]);
  const problems = emitterProblems(emitter, entityCount);
  const set = (patch: Partial<StreamEmitter>) =>
    change({ ...schema, emitter: { ...emitter, ...patch } });
  const setState = (state: StateValue[]) => set({ state });

  if (schema.source === "REPLAY") {
    return (
      <section className="flex flex-col gap-10 py-2 md:flex-row md:items-center md:gap-14">
        <div className="flex max-w-md flex-col items-start gap-3">
          <h2 className="max-w-md text-lg font-semibold tracking-tight text-balance">
            {schema.replay
              ? t("streams.emitter.fromReplay", { name: schema.replay.name })
              : t("streams.emitter.fromReplayNone")}
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-fg-muted">
            {t("streams.emitter.fromReplayDetail")}
          </p>
        </div>
        <SourcesFlow
          labels={FLOW_ROWS.map((_, index) =>
            t("streams.emitter.flowEvent", { number: index + 1 }),
          )}
          icon={IconReplay}
        />
      </section>
    );
  }

  if (schema.source === "RESOURCE") {
    const resource = resources.find((candidate) => candidate.basePath === schema.resourcePath);
    const name = resource?.name ?? schema.resourcePath;
    return (
      <section className="flex flex-col gap-10 py-2 md:flex-row md:items-center md:gap-14">
        <div className="flex max-w-md flex-col items-start gap-3">
          <h2 className="max-w-md text-lg font-semibold tracking-tight text-balance">
            {t("streams.emitter.fromResource", { name })}
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-fg-muted">
            {t("streams.emitter.fromResourceDetail")}
          </p>
          {resource && (
            <Link
              to={`/app/projects/${projectId}/resources/${resource.id}`}
              className="mt-2 inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
            >
              <NavResources className="size-4" aria-hidden />
              {t("streams.schema.editResource")}
            </Link>
          )}
        </div>
        <SourcesFlow
          labels={FLOW_ROWS.map((_, index) =>
            t("streams.emitter.flowRecord", { number: index + 1 }),
          )}
          icon={NavResources}
        />
      </section>
    );
  }

  if (!emitter.enabled) {
    return (
      <section className="flex flex-col gap-10 py-2 md:flex-row md:items-center md:gap-14">
        <div className="flex max-w-md flex-col items-start gap-3">
          <h2 className="max-w-md text-lg font-semibold tracking-tight text-balance">
            {t("streams.emitter.offTitle")}
          </h2>
          <p className="max-w-md text-sm leading-relaxed text-fg-muted">
            {t("streams.emitter.offDetail")}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                // One source tells little: start with a few, and show where to set how many.
                change({
                  ...schema,
                  entityCount: entityCount > 1 ? entityCount : FIRST_SOURCES,
                  emitter: { ...emitter, enabled: true },
                });
                requestAnimationFrame(() => {
                  const count = document.getElementById("emitter-count");
                  if (count instanceof HTMLInputElement) count.select();
                });
              }}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
            >
              <TabSource className="size-4" aria-hidden />
              {t("streams.emitter.turnOn")}
            </button>
            <span className="text-sm text-fg-subtle">{t("streams.emitter.optional")}</span>
          </div>
        </div>
        <SourcesFlow
          labels={FLOW_ROWS.map((index) => sourceId(emitter, index))}
          more={t("streams.emitter.flowMore", {
            count: Math.max(entityCount, FIRST_SOURCES) - FLOW_ROWS.length,
          })}
          icon={TabSource}
        />
      </section>
    );
  }

  /** Sources off: the stream sends as one, and fields that took from the source make their own. */
  const turnOff = () => {
    const fields = unlinkAll(schema.fields);
    onChange({
      ...schema,
      entityCount: 1,
      fields,
      notices: schema.notices.map((notice) => ({ ...notice, fields: unlinkAll(notice.fields) })),
      emitter: { ...emitter, enabled: false },
    });
    if (JSON.stringify(fields) !== JSON.stringify(schema.fields)) {
      toast.info(t("streams.emitter.offToast"), t("streams.emitter.offToastDetail"));
    }
  };

  const headerError = (problem: "name" | "idPrefix" | "count") =>
    (showErrors || problem !== "name") && problems.header.has(problem);
  const last = sourceId(emitter, Math.max(entityCount, 1) - 1);

  const broken = brokenLinks(schema.fields, emitter);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex flex-col gap-8">
        {broken.length > 0 && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger/8 px-4 py-3 text-sm text-danger"
          >
            <span>{t("streams.emitter.brokenBanner", { names: broken.join(", ") })}</span>
            <button
              type="button"
              onClick={onShowEvents}
              className="font-medium underline-offset-2 hover:underline"
            >
              {t("streams.emitter.brokenAction")}
            </button>
          </div>
        )}
        <section className="flex flex-wrap items-start gap-4 rounded-2xl bg-surface p-5 shadow-card">
          <Slot label={t("streams.emitter.icon")}>
            <IconPicker
              value={isIconKey(emitter.icon) ? emitter.icon : "chart"}
              onChange={(icon) => set({ icon })}
              name="emitter-icon"
            />
          </Slot>
          <Slot
            label={t("streams.emitter.kind")}
            htmlFor="emitter-name"
            error={headerError("name") ? t("errors.required") : undefined}
            className="min-w-48 flex-1"
          >
            <Input
              id="emitter-name"
              value={emitter.name}
              maxLength={60}
              onChange={(event) => set({ name: event.target.value })}
              placeholder={t("streams.emitter.kindPlaceholder")}
              aria-invalid={headerError("name")}
            />
          </Slot>
          <Slot
            label={t("streams.emitter.prefix")}
            htmlFor="emitter-prefix"
            error={headerError("idPrefix") ? t("streams.emitter.errors.prefix") : undefined}
            className="w-36"
          >
            <Input
              id="emitter-prefix"
              value={emitter.idPrefix}
              maxLength={24}
              spellCheck={false}
              autoComplete="off"
              onChange={(event) => set({ idPrefix: event.target.value })}
              aria-invalid={headerError("idPrefix")}
              className="font-mono"
            />
          </Slot>
          <Slot
            label={t("streams.emitter.count")}
            htmlFor="emitter-count"
            help={t("streams.emitter.countHelp")}
            error={
              headerError("count") ? t("streams.create.between", { max: MAX_SOURCES }) : undefined
            }
            className="w-32"
          >
            <NumberInput
              id="emitter-count"
              value={entityCount}
              onChange={(next) => onChange({ ...schema, entityCount: next })}
              min={1}
              max={MAX_SOURCES}
              invalid={headerError("count")}
            />
          </Slot>
          <div className="flex basis-full flex-wrap items-center justify-between gap-3">
            <span className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-xs text-fg-subtle">
                {entityCount > 1
                  ? t("streams.emitter.ids", { first: sourceId(emitter, 0), last })
                  : sourceId(emitter, 0)}
              </p>
              <button
                type="button"
                onClick={() => setSourcesOpen(true)}
                disabled={problems.header.has("count")}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50"
              >
                <IconViewList className="size-3.5" aria-hidden />
                {entityCount > 1
                  ? t("streams.emitter.viewSources", { count: entityCount })
                  : t("streams.emitter.viewSource")}
              </button>
            </span>
            <button
              type="button"
              onClick={turnOff}
              className="text-xs font-medium text-fg-subtle transition-colors hover:text-danger"
            >
              {t("streams.emitter.turnOff")}
            </button>
          </div>
        </section>

        <Group
          title={t("streams.emitter.traits")}
          help={t("streams.emitter.traitsHelp")}
          count={emitter.traits.length}
        >
          <FieldsEditor
            fields={emitter.traits}
            onChange={(traits) => {
              // A renamed trait keeps the event fields that take it.
              const renamed = renamedIn(emitter.traits, traits);
              change({
                ...schema,
                emitter: { ...emitter, traits },
                fields: renamed
                  ? renameLinks(schema.fields, "trait", renamed.from, renamed.to)
                  : schema.fields,
              });
            }}
            idField={null}
            siblings={resources}
            showErrors={showErrors}
          />
        </Group>

        <Group
          title={t("streams.emitter.state")}
          help={t("streams.emitter.stateHelp")}
          count={emitter.state.length}
          action={
            <span className="flex items-center gap-2">
              <SegmentedControl
                legend={t("resources.views.label")}
                name="state-view"
                value={stateView}
                onChange={(next) => {
                  if (next === stateView || (next === "visual" && stateBlocking)) return;
                  if (next === "template") {
                    setStateText({ text: toStateTemplate(emitter.state), source: emitter.state });
                  }
                  setStateView(next);
                }}
                options={[
                  {
                    value: "visual",
                    label: t("resources.views.visual"),
                    icon: IconViewList,
                    disabled: stateBlocking,
                    title: stateBlocking ? t("resources.template.fixFirst") : undefined,
                  },
                  { value: "template", label: t("resources.views.template"), icon: IconTemplate },
                ]}
              />
              {stateView === "visual" && (
                <button
                  type="button"
                  onClick={() =>
                    setState([
                      ...emitter.state,
                      newStateValue([
                        ...emitter.state.map((value) => value.name),
                        ...emitter.traits.map((trait) => trait.name),
                      ]),
                    ])
                  }
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-brand-text transition-colors hover:bg-brand-soft/40"
                >
                  <IconPlus className="size-4" aria-hidden />
                  {t("streams.emitter.addState")}
                </button>
              )}
            </span>
          }
        >
          {stateView === "template" ? (
            <TemplateEditor
              value={stateText.text}
              onChange={(text) => {
                const parsed = fromStateTemplate(text);
                if (!parsed.ok) {
                  setStateText({ text, source: emitter.state });
                  return;
                }
                setStateText({ text, source: parsed.state });
                const renamed = renamedIn(emitter.state, parsed.state);
                change({
                  ...schema,
                  emitter: { ...emitter, state: parsed.state },
                  fields: renamed
                    ? renameLinks(schema.fields, "state", renamed.from, renamed.to)
                    : schema.fields,
                });
              }}
              check={stateCheck}
              message={(issue) =>
                issue.code === "state"
                  ? t(`streams.emitter.templateErrors.${templateErrorOf(issue.detail)}`)
                  : t(`resources.template.errors.${issue.code}`, {
                      path: issue.path.join(".") || "-",
                      detail: issue.detail ?? "",
                    })
              }
              completions={[]}
              snippets={[]}
              label={t("streams.emitter.stateTemplate")}
            />
          ) : emitter.state.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">
              {t("streams.emitter.noState")}
            </p>
          ) : (
            <div className="@container flex flex-col gap-2">
              <ul className="flex flex-col gap-2">
                {emitter.state.map((value, index) => (
                  <StateRow
                    // Rows are edited in place and never reordered.
                    // oxlint-disable-next-line react/no-array-index-key
                    key={index}
                    value={value}
                    index={index}
                    problems={problems.state[index] ?? new Set()}
                    showErrors={showErrors}
                    onChange={(next) =>
                      change({
                        ...schema,
                        emitter: {
                          ...emitter,
                          state: emitter.state.map((current, at) =>
                            at === index ? next : current,
                          ),
                        },
                        // A renamed value keeps the event fields that take it.
                        fields:
                          next.name === value.name
                            ? schema.fields
                            : renameLinks(schema.fields, "state", value.name, next.name),
                      })
                    }
                    onRemove={() => setState(emitter.state.filter((_, at) => at !== index))}
                  />
                ))}
              </ul>
            </div>
          )}
        </Group>

        <SourceStates schema={schema} onChange={change} showErrors={showErrors} />
      </div>

      <SourcePreview
        projectId={projectId}
        emitter={emitter}
        count={entityCount}
        fields={schema.fields}
        onReseed={() => set({ seed: emitter.seed + 1 })}
      />
      <SourcesDialog
        projectId={projectId}
        emitter={emitter}
        count={entityCount}
        open={sourcesOpen}
        onOpenChange={setSourcesOpen}
        onChange={set}
      />
    </div>
  );
}
