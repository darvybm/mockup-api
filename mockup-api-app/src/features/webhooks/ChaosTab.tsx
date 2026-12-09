import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { Badge } from "@/components/ui/Badge";
import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import {
  alteredPercent,
  chaosProblems,
  CONTENT_KINDS,
  DELIVERY_KINDS,
  exampleRun,
  SETTINGS_OF,
  type WebhookChaos,
  type WebhookChaosKind,
} from "./webhook-chaos";

const NUMBER = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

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
  kind: WebhookChaosKind;
  on: boolean;
  onToggle: (on: boolean) => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const name = t(`webhooks.chaos.kinds.${kind}.label`);
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-surface px-4 py-3 shadow-card transition-shadow",
        on && "ring-1 ring-brand/30",
      )}
    >
      <span className="flex min-w-48 flex-1 items-center gap-1.5">
        <span className="text-sm font-medium">{name}</span>
        <HelpHint label={t("webhooks.chaos.about", { name })}>
          {t(`webhooks.chaos.kinds.${kind}.help`)}
        </HelpHint>
      </span>
      <span className="flex items-start gap-3">{children}</span>
      <Switch checked={on} onCheckedChange={onToggle} aria-label={name} />
    </li>
  );
}

/**
 * Faults sent on purpose, to test how the app copes: a bad signature, a broken or incomplete
 * body, deliveries twice, late, out of order or in a burst. On the side, a run of deliveries with
 * one example of each fault turned on, and the share that would arrive altered. Same layout as
 * a stream's chaos.
 */
export function ChaosTab({
  chaos,
  onChange,
  eventType,
  showErrors,
}: {
  chaos: WebhookChaos;
  onChange: (chaos: WebhookChaos) => void;
  eventType: string;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const problems = chaosProblems(chaos);
  const set = (patch: Partial<WebhookChaos>) => onChange({ ...chaos, ...patch });
  const on = (kind: WebhookChaosKind) => chaos.active.includes(kind);
  const toggle = (kind: WebhookChaosKind, next: boolean) =>
    set({
      active: next ? [...chaos.active, kind] : chaos.active.filter((active) => active !== kind),
    });
  const run = exampleRun(chaos, eventType);

  const sections = [
    { key: "content", title: t("webhooks.chaos.content"), kinds: CONTENT_KINDS },
    { key: "delivery", title: t("webhooks.chaos.delivery"), kinds: DELIVERY_KINDS },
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
                  {SETTINGS_OF[kind].map((spec) => {
                    const invalid = showErrors && problems.has(spec.key);
                    return (
                      <Setting
                        key={spec.key}
                        id={`webhook-chaos-${spec.key}`}
                        label={t(`webhooks.chaos.settings.${spec.label}`)}
                        error={
                          invalid
                            ? t("webhooks.chaos.range", {
                                min: spec.min,
                                max: spec.max,
                                unit: spec.unit ?? "",
                              })
                            : undefined
                        }
                        disabled={!on(kind)}
                      >
                        <NumberInput
                          id={`webhook-chaos-${spec.key}`}
                          value={chaos[spec.key] / spec.scale}
                          onChange={(value) => set({ [spec.key]: Math.round(value * spec.scale) })}
                          min={spec.min}
                          max={spec.max}
                          unit={spec.unit}
                          invalid={invalid}
                        />
                      </Setting>
                    );
                  })}
                </KindRow>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <aside className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
        <span className="text-sm font-semibold text-fg">{t("webhooks.chaos.example")}</span>
        <ol className="flex flex-col gap-1.5 font-mono text-[11px]">
          {run.map((line, index) =>
            line.kind === "note" ? (
              <li
                // The run is built in order and never reordered.
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className="my-1 flex items-center gap-2 text-warning"
              >
                <span className="h-px flex-1 bg-warning/40" />
                <span className="text-center">
                  {t("webhooks.chaos.burstNote", { count: line.burst })}
                </span>
                <span className="h-px flex-1 bg-warning/40" />
              </li>
            ) : (
              <li
                // oxlint-disable-next-line react/no-array-index-key
                key={index}
                className={cn(
                  "flex flex-col gap-1 rounded-lg px-2 py-1.5",
                  line.chaos && "bg-warning/8",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="text-fg-subtle">#{line.seq}</span>
                  {line.chaos && (
                    <Badge tone="warning">
                      {t(`webhooks.chaos.kinds.${line.chaos}.badge`, {
                        seconds: Math.round(chaos.delayMs / 1000),
                      })}
                    </Badge>
                  )}
                </span>
                <span className={line.chaos ? "break-all text-fg" : "truncate text-fg-muted"}>
                  {line.detail}
                </span>
              </li>
            ),
          )}
        </ol>
        <div className="flex flex-col-reverse gap-1 border-t border-line pt-4">
          <span className="text-xs text-fg-subtle">{t("webhooks.chaos.altered")}</span>
          <span className="text-lg leading-none font-semibold tabular-nums">
            {NUMBER.format(alteredPercent(chaos))} %
          </span>
        </div>
      </aside>
    </div>
  );
}
