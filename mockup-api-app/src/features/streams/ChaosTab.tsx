import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/Badge";
import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import type { StreamDetail, StreamSchema } from "./api";
import {
  alteredPercent,
  chaosProblems,
  CONNECT_KINDS,
  CONNECTION_KINDS,
  DATA_KINDS,
  exampleRun,
  REJECT_STATUSES,
  SETTINGS_OF,
  type ChaosKind,
  type StreamChaos,
} from "./stream-chaos";
import { NUMBER } from "./stream-format";

/** A setting's label over its control, dimmed while its kind is off, and its error under it. */
function Setting({
  id,
  label,
  error,
  disabled,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1", disabled && "opacity-50")}>
      <label htmlFor={id} className="text-xs text-fg-subtle">
        {label}
      </label>
      <div className="w-28">
        <fieldset disabled={disabled} className="contents">
          {children}
        </fieldset>
      </div>
      {error && <span className="max-w-28 text-xs text-danger">{error}</span>}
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

const NOTE_TONES = {
  danger: "text-danger",
  warning: "text-warning",
  neutral: "text-fg-subtle",
} as const;
const NOTE_LINES = {
  danger: "bg-danger/30",
  warning: "bg-warning/40",
  neutral: "bg-line-strong",
} as const;

/**
 * Faults sent on purpose, to test what receives the stream: broken or changing data, a
 * connection that drops, stalls or expires, and connections refused or slow to open. On the
 * side, a run of events with one example of each fault turned on, and the share of events that
 * would arrive altered.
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
  const set = (patch: Partial<StreamChaos>) =>
    onChange({ ...schema, chaos: { ...chaos, ...patch } });
  const on = (kind: ChaosKind) => chaos.active.includes(kind);
  const toggle = (kind: ChaosKind, next: boolean) =>
    set({
      active: next ? [...chaos.active, kind] : chaos.active.filter((active) => active !== kind),
    });
  const altered = alteredPercent(chaos);
  const run = exampleRun(stream.sample, chaos);

  /** A kind's settings, read from its list, and the status a refusal answers with. */
  const settingsOf = (kind: ChaosKind) => (
    <>
      {SETTINGS_OF[kind].map((spec) => (
        <Setting
          key={spec.key}
          id={`chaos-${spec.key}`}
          label={t(`streams.chaos.settings.${spec.label}`)}
          error={
            showErrors && problems.has(spec.key)
              ? t("streams.chaos.range", { min: spec.min, max: spec.max, unit: spec.unit })
              : undefined
          }
          disabled={!on(kind)}
        >
          <NumberInput
            id={`chaos-${spec.key}`}
            value={chaos[spec.key]}
            onChange={(value) => set({ [spec.key]: value })}
            min={spec.min}
            max={spec.max}
            unit={spec.unit}
            invalid={showErrors && problems.has(spec.key)}
          />
        </Setting>
      ))}
      {kind === "REJECT_CONNECTIONS" && (
        <Setting
          id="chaos-rejectStatus"
          label={t("streams.chaos.settings.status")}
          error={undefined}
          disabled={!on(kind)}
        >
          <Select
            id="chaos-rejectStatus"
            value={String(chaos.rejectStatus)}
            onValueChange={(value) =>
              set({
                rejectStatus:
                  REJECT_STATUSES.find((status) => String(status) === value) ?? chaos.rejectStatus,
              })
            }
            options={REJECT_STATUSES.map((status) => ({
              value: String(status),
              label: String(status),
            }))}
            className="w-full"
          />
        </Setting>
      )}
    </>
  );

  const sections = [
    { key: "data", title: t("streams.chaos.data"), kinds: DATA_KINDS },
    { key: "connection", title: t("streams.chaos.connection"), kinds: CONNECTION_KINDS },
    { key: "connect", title: t("streams.chaos.connect"), kinds: CONNECT_KINDS },
  ] as const;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        {sections.map((section) => (
          <section key={section.key} className="flex flex-col gap-2">
            <h2 className="mb-1 text-sm font-medium">{section.title}</h2>
            <ul className="flex flex-col gap-2">
              {section.kinds.map((kind) => (
                <KindRow
                  key={kind}
                  kind={kind}
                  on={on(kind)}
                  onToggle={(next) => toggle(kind, next)}
                >
                  {settingsOf(kind)}
                </KindRow>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <aside className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
        <span className="text-sm font-semibold text-fg">{t("streams.chaos.example")}</span>
        <ol className="flex flex-col gap-1.5 font-mono text-[11px]">
          {run.map((line, index) =>
            line.kind === "note" ? (
              <li
                // The run is built in order and never reordered.
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className={cn("my-1 flex items-center gap-2", NOTE_TONES[line.tone])}
              >
                <span className={cn("h-px flex-1", NOTE_LINES[line.tone])} />
                <span className="text-center">
                  {t(`streams.chaos.notes.${line.note}`, line.values)}
                </span>
                <span className={cn("h-px flex-1", NOTE_LINES[line.tone])} />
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
                {line.parts.map((part, partIndex) => (
                  <span
                    // oxlint-disable-next-line react/no-array-index-key
                    key={partIndex}
                    className={cn(
                      // A faulty event is shown whole, so the fault can be seen.
                      line.chaos ? "break-all text-fg" : "truncate text-fg-muted",
                      line.parts.length > 1 && "border-l-2 border-dashed border-warning/50 pl-2",
                    )}
                  >
                    {part}
                  </span>
                ))}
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
