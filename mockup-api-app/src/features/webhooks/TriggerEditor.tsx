import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconBolt, IconClock, NavResources, NavStreams } from "@/components/icons";
import { Field } from "@/components/ui/Field";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";
import { cn } from "@/lib/cn";

import type { WebhookTrigger } from "./api";
import {
  EVERY_MAX,
  RESOURCE_EVENTS,
  TRIGGER_KINDS,
  triggerOf,
  triggerProblem,
  type TriggerKind,
} from "./webhook-trigger";

type Unit = "seconds" | "minutes" | "hours";

const KIND_ICONS = {
  RESOURCE: NavResources,
  STREAM: NavStreams,
  SCHEDULE: IconClock,
  MANUAL: IconBolt,
} as const;
const UNITS: readonly Unit[] = ["seconds", "minutes", "hours"];
const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 } as const;
/** Every stream event, whatever its type. */
const ANY = "*";

const unitOf = (seconds: number): Unit =>
  seconds >= 3600 && seconds % 3600 === 0
    ? "hours"
    : seconds >= 60 && seconds % 60 === 0
      ? "minutes"
      : "seconds";

/** When a webhook is sent, as radio cards. */
function KindCards({
  value,
  onChange,
  name,
  hideLegend,
}: {
  value: TriggerKind;
  onChange: (kind: TriggerKind) => void;
  name: string;
  hideLegend: boolean;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className={cn("mb-2 text-sm font-medium", hideLegend && "sr-only")}>
        {t("webhooks.create.when")}
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {TRIGGER_KINDS.map((kind) => {
          const Icon = KIND_ICONS[kind];
          const selected = kind === value;
          return (
            <label
              key={kind}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                selected ? "border-brand bg-brand-soft/40" : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name={name}
                value={kind}
                checked={selected}
                onChange={() => onChange(kind)}
                className="sr-only"
              />
              <Icon
                className={cn(
                  "mt-0.5 size-[18px] shrink-0",
                  selected ? "text-brand-text" : "text-fg-subtle",
                )}
                aria-hidden
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-fg">
                  {t(`webhooks.create.kinds.${kind}.label`)}
                </span>
                <span className="text-xs text-fg-muted">
                  {t(`webhooks.create.kinds.${kind}.description`)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * When a webhook is sent: a change in a resource (and which ones), a stream's events (and which
 * type), a schedule, or only by hand. Used to create a webhook and on its settings.
 */
export function TriggerEditor({
  value,
  onChange,
  projectId,
  showErrors,
  name,
  hideLegend = false,
}: {
  value: WebhookTrigger;
  onChange: (trigger: WebhookTrigger) => void;
  projectId: string;
  showErrors: boolean;
  /** Radio group names, unique on the page. */
  name: string;
  /** When a title around it already says what it is. */
  hideLegend?: boolean;
}) {
  const { t } = useTranslation();
  const resources = useResources(projectId).data ?? [];
  const streams = useStreams(projectId).data ?? [];
  const [chosenUnit, setUnit] = useState<Unit>(() =>
    value.kind === "SCHEDULE" ? unitOf(value.everySeconds) : "hours",
  );
  // A time that no longer fits the chosen unit (after discarding, say) shows in one it fits.
  const unit =
    value.kind !== "SCHEDULE" || value.everySeconds % UNIT_SECONDS[chosenUnit] === 0
      ? chosenUnit
      : unitOf(value.everySeconds);
  const problem = showErrors ? triggerProblem(value) : null;

  return (
    <div className="flex flex-col gap-5">
      <KindCards
        value={value.kind}
        onChange={(kind) => {
          if (kind === value.kind) return;
          const next = triggerOf(kind, resources, streams);
          if (next.kind === "SCHEDULE") setUnit(unitOf(next.everySeconds));
          onChange(next);
        }}
        name={`${name}-kind`}
        hideLegend={hideLegend}
      />

      {value.kind === "RESOURCE" &&
        (resources.length === 0 ? (
          <p
            data-invalid={problem === "resource" || undefined}
            className={cn("text-sm", problem === "resource" ? "text-danger" : "text-fg-muted")}
          >
            {t("webhooks.create.noResources")}
          </p>
        ) : (
          <div className="flex flex-col gap-5">
            <Field label={t("webhooks.create.resource")}>
              {(control) => (
                <Select
                  {...control}
                  value={value.resourcePath}
                  onValueChange={(resourcePath) => onChange({ ...value, resourcePath })}
                  options={resources.map((candidate) => ({
                    value: candidate.basePath,
                    label: `${candidate.name}  ${candidate.basePath}`,
                  }))}
                  size="lg"
                  className="rounded-xl"
                />
              )}
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">{t("webhooks.create.events")}</legend>
              <div className="flex flex-wrap gap-2">
                {RESOURCE_EVENTS.map((option) => {
                  const on = value.events.includes(option);
                  return (
                    <label
                      key={option}
                      className={cn(
                        "flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm transition-colors",
                        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                        on
                          ? "border-brand bg-brand-soft/40 font-medium text-fg"
                          : "border-line text-fg-muted hover:border-line-strong",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          onChange({
                            ...value,
                            events: RESOURCE_EVENTS.filter((candidate) =>
                              candidate === option ? !on : value.events.includes(candidate),
                            ),
                          })
                        }
                        className="sr-only"
                      />
                      {t(`webhooks.create.eventNames.${option}`)}
                    </label>
                  );
                })}
              </div>
              {problem === "events" && (
                <p className="text-xs text-danger">{t("webhooks.create.noEvents")}</p>
              )}
            </fieldset>
          </div>
        ))}

      {value.kind === "STREAM" &&
        (streams.length === 0 ? (
          <p
            data-invalid={problem === "stream" || undefined}
            className={cn("text-sm", problem === "stream" ? "text-danger" : "text-fg-muted")}
          >
            {t("webhooks.create.noStreams")}
          </p>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={t("webhooks.create.stream")}>
              {(control) => (
                <Select
                  {...control}
                  value={value.streamId}
                  onValueChange={(streamId) => onChange({ ...value, streamId, eventType: null })}
                  options={streams.map((candidate) => ({
                    value: candidate.id,
                    label: candidate.name,
                  }))}
                  size="lg"
                  className="rounded-xl"
                />
              )}
            </Field>
            <Field label={t("webhooks.create.eventType")}>
              {(control) => {
                const stream = streams.find((candidate) => candidate.id === value.streamId);
                const types = stream
                  ? [...new Set([stream.eventName, ...stream.notices.map((notice) => notice.name)])]
                  : [];
                return (
                  <Select
                    {...control}
                    value={value.eventType ?? ANY}
                    onValueChange={(type) =>
                      onChange({ ...value, eventType: type === ANY ? null : type })
                    }
                    options={[
                      { value: ANY, label: t("webhooks.create.anyEvent") },
                      ...types.map((type) => ({ value: type, label: type })),
                    ]}
                    size="lg"
                    className="rounded-xl"
                  />
                );
              }}
            </Field>
          </div>
        ))}

      {value.kind === "SCHEDULE" && (
        <Field
          label={t("webhooks.create.every")}
          error={problem === "every" ? t("webhooks.create.everyInvalid") : undefined}
        >
          {(control) => (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-28">
                <NumberInput
                  id={control.id}
                  value={value.everySeconds / UNIT_SECONDS[unit]}
                  onChange={(every) =>
                    onChange({ ...value, everySeconds: Math.round(every * UNIT_SECONDS[unit]) })
                  }
                  min={1}
                  max={EVERY_MAX / UNIT_SECONDS[unit]}
                  invalid={problem === "every"}
                />
              </div>
              <SegmentedControl
                legend={t("webhooks.create.unit")}
                name={`${name}-unit`}
                value={unit}
                onChange={(next) => {
                  const every = value.everySeconds / UNIT_SECONDS[unit];
                  setUnit(next);
                  onChange({ ...value, everySeconds: Math.round(every * UNIT_SECONDS[next]) });
                }}
                options={UNITS.map((option) => ({
                  value: option,
                  label: t(`webhooks.create.units.${option}`),
                }))}
              />
            </div>
          )}
        </Field>
      )}

      {value.kind === "MANUAL" && (
        <p className="text-sm text-fg-muted">{t("webhooks.create.manualHint")}</p>
      )}
    </div>
  );
}
