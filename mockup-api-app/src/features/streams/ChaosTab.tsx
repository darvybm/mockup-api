import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/Badge";
import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import type { StreamDetail, StreamSchema } from "./api";
import {
  alteredPercent,
  chaosProblems,
  DATA_KINDS,
  exampleRun,
  MAX_DELAY_SECONDS,
  MAX_DISCONNECT_EVERY_MINUTES,
  MAX_DISCONNECT_SECONDS,
  PERCENT_OF,
  type ChaosKind,
  type ChaosProblem,
  type StreamChaos,
} from "./stream-chaos";
import { NUMBER } from "./stream-format";

/** One setting of a kind: a small number with its unit, and its error underneath. */
function Setting({
  id,
  label,
  value,
  onChange,
  min,
  max,
  unit,
  error,
  disabled,
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  unit: string;
  error: string | undefined;
  disabled: boolean;
}) {
  return (
    <div className={cn("flex flex-col gap-1", disabled && "opacity-50")}>
      <label htmlFor={id} className="text-xs text-fg-subtle">
        {label}
      </label>
      <div className="w-28">
        <fieldset disabled={disabled} className="contents">
          <NumberInput
            id={id}
            value={value}
            onChange={onChange}
            min={min}
            max={max}
            unit={unit}
            invalid={error !== undefined}
          />
        </fieldset>
      </div>
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

/** A kind of chaos: its name and help, its settings, and the switch that turns it on. */
function KindRow({
  kind,
  on,
  onToggle,
  children,
}: {
  kind: ChaosKind;
  on: boolean;
  onToggle: (on: boolean) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const name = t(`streams.chaos.kinds.${kind}.label`);
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-surface px-4 py-3 shadow-card transition-shadow",
        on && "ring-1 ring-brand/30",
      )}
    >
      <span className="flex min-w-48 flex-1 items-center gap-1.5">
        <span className="text-sm font-medium">{name}</span>
        <HelpHint label={t("streams.chaos.about", { name })}>
          {t(`streams.chaos.kinds.${kind}.help`)}
        </HelpHint>
      </span>
      <span className="flex items-start gap-3">{children}</span>
      <Switch checked={on} onCheckedChange={onToggle} aria-label={name} />
    </li>
  );
}

/**
 * Faults sent on purpose, to test what receives the stream: duplicated, late, incomplete or
 * broken events, and a connection that drops now and then. On the side, a run of events with one
 * example of each fault turned on, and the share of events that would arrive altered.
 */
export function ChaosTab({
  stream,
  schema,
  onChange,
  showErrors,
}: {
  stream: StreamDetail;
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const { chaos } = schema;
  const problems = chaosProblems(chaos);
  const errorOf = (problem: ChaosProblem) =>
    showErrors && problems.has(problem) ? t(`streams.chaos.errors.${problem}`) : undefined;
  const set = (patch: Partial<StreamChaos>) =>
    onChange({ ...schema, chaos: { ...chaos, ...patch } });
  const on = (kind: ChaosKind) => chaos.active.includes(kind);
  const toggle = (kind: ChaosKind, next: boolean) =>
    set({
      active: next ? [...chaos.active, kind] : chaos.active.filter((active) => active !== kind),
    });
  const altered = alteredPercent(chaos);
  const run = exampleRun(stream.sample, chaos);

  const percent = (kind: (typeof DATA_KINDS)[number]) => {
    const key = PERCENT_OF[kind];
    return (
      <Setting
        id={`chaos-${key}`}
        label={t("streams.chaos.share")}
        value={chaos[key]}
        onChange={(value) => set({ [key]: value })}
        min={1}
        max={100}
        unit="%"
        error={errorOf(key)}
        disabled={!on(kind)}
      />
    );
  };

  /** The settings of a kind, in the order they are read. */
  const settingsOf = (kind: ChaosKind) =>
    kind === "DISCONNECTS" ? (
      <>
        <Setting
          id="chaos-disconnectEveryMinutes"
          label={t("streams.chaos.every")}
          value={chaos.disconnectEveryMinutes}
          onChange={(disconnectEveryMinutes) => set({ disconnectEveryMinutes })}
          min={1}
          max={MAX_DISCONNECT_EVERY_MINUTES}
          unit="min"
          error={errorOf("disconnectEveryMinutes")}
          disabled={!on("DISCONNECTS")}
        />
        <Setting
          id="chaos-disconnectSeconds"
          label={t("streams.chaos.lasts")}
          value={chaos.disconnectSeconds}
          onChange={(disconnectSeconds) => set({ disconnectSeconds })}
          min={1}
          max={MAX_DISCONNECT_SECONDS}
          unit="s"
          error={errorOf("disconnectSeconds")}
          disabled={!on("DISCONNECTS")}
        />
      </>
    ) : (
      <>
        {percent(kind)}
        {kind === "OUT_OF_ORDER" && (
          <Setting
            id="chaos-maxDelaySeconds"
            label={t("streams.chaos.maxDelay")}
            value={chaos.maxDelaySeconds}
            onChange={(maxDelaySeconds) => set({ maxDelaySeconds })}
            min={1}
            max={MAX_DELAY_SECONDS}
            unit="s"
            error={errorOf("maxDelaySeconds")}
            disabled={!on(kind)}
          />
        )}
      </>
    );

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h2 className="mb-1 text-sm font-medium">{t("streams.chaos.data")}</h2>
          <ul className="flex flex-col gap-2">
            {DATA_KINDS.map((kind) => (
              <KindRow key={kind} kind={kind} on={on(kind)} onToggle={(next) => toggle(kind, next)}>
                {settingsOf(kind)}
              </KindRow>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="mb-1 text-sm font-medium">{t("streams.chaos.connection")}</h2>
          <ul className="flex flex-col gap-2">
            <KindRow
              kind="DISCONNECTS"
              on={on("DISCONNECTS")}
              onToggle={(next) => toggle("DISCONNECTS", next)}
            >
              {settingsOf("DISCONNECTS")}
            </KindRow>
          </ul>
        </section>
      </div>

      <aside className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
        <span className="font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
          {t("streams.chaos.example")}
        </span>
        <ol className="flex flex-col gap-1.5 font-mono text-[11px]">
          {run.map((line, index) =>
            line.kind === "drop" ? (
              <li
                // The run is built in order and never reordered.
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className="my-1 flex items-center gap-2 text-danger"
              >
                <span className="h-px flex-1 bg-danger/30" />
                {t("streams.chaos.dropped", { seconds: line.seconds })}
                <span className="h-px flex-1 bg-danger/30" />
              </li>
            ) : (
              <li
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className={cn(
                  "flex flex-col gap-1 rounded-lg px-2 py-1.5",
                  line.chaos ? "bg-warning/8" : "",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="text-fg-subtle">#{line.seq}</span>
                  {line.chaos && (
                    <Badge tone="warning">
                      {t(`streams.chaos.kinds.${line.chaos}.badge`, { field: line.detail ?? "" })}
                    </Badge>
                  )}
                </span>
                <span
                  className={cn(
                    // A faulty event is shown whole, so the fault can be seen.
                    line.chaos ? "break-all text-fg" : "truncate text-fg-muted",
                  )}
                >
                  {line.body}
                </span>
              </li>
            ),
          )}
        </ol>
        <div className="flex flex-col-reverse gap-1 border-t border-line pt-4">
          <span className="text-xs text-fg-subtle">{t("streams.chaos.altered")}</span>
          <span className="text-lg leading-none font-semibold tabular-nums">
            {NUMBER.format(altered)} %
          </span>
        </div>
      </aside>
    </div>
  );
}
