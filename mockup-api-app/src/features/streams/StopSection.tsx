import { useId } from "react";
import { useTranslation } from "react-i18next";

import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";

import { minutesOf, NUMBER } from "./stream-format";
import {
  DEFAULT_STOP,
  MAX_STOP,
  STOP_KINDS,
  type StopKind,
  type StreamStop,
} from "./stream-rhythm";

type Choice = StopKind | "NEVER";
const CHOICES: readonly Choice[] = ["NEVER", ...STOP_KINDS];

/**
 * When the stream pauses on its own, as the last group of the rhythm card: never, after so many
 * events or after so many minutes.
 */
export function StopSection({
  stop,
  onChange,
  perSecond,
  error,
}: {
  stop: StreamStop | null;
  onChange: (stop: StreamStop | null) => void;
  /** The stream's average rate, to tell how long the stop takes or how much it sends. */
  perSecond: number;
  error: string | undefined;
}) {
  const { t } = useTranslation();
  const id = useId();
  const valid = stop !== null && Number.isFinite(stop.value) && stop.value > 0;
  const estimate =
    valid && perSecond > 0
      ? stop.kind === "EVENTS"
        ? stop.value / perSecond < 60
          ? t("streams.stop.takesSeconds", {
              seconds: Math.max(1, Math.round(stop.value / perSecond)),
            })
          : t("streams.stop.takes", { time: minutesOf(stop.value / perSecond) })
        : t("streams.stop.sends", { value: NUMBER.format(Math.round(stop.value * 60 * perSecond)) })
      : undefined;

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-5">
      <div className="flex items-center gap-1.5">
        <label htmlFor={`${id}-kind`} className="text-sm font-medium">
          {t("streams.stop.title")}
        </label>
        <HelpHint label={t("streams.stop.title")}>{t("streams.stop.help")}</HelpHint>
      </div>
      <div className="flex gap-2">
        <Select
          id={`${id}-kind`}
          value={stop?.kind ?? "NEVER"}
          onValueChange={(choice: Choice) =>
            onChange(choice === "NEVER" ? null : { kind: choice, value: DEFAULT_STOP[choice] })
          }
          options={CHOICES.map((choice) => ({
            value: choice,
            label: t(`streams.stop.choices.${choice}`),
          }))}
          className="min-w-0 flex-1"
        />
        {stop && (
          <div className="w-40 shrink-0">
            <label htmlFor={`${id}-value`} className="sr-only">
              {t(stop.kind === "EVENTS" ? "streams.stop.events" : "streams.stop.minutes")}
            </label>
            <NumberInput
              id={`${id}-value`}
              value={stop.value}
              min={1}
              max={MAX_STOP[stop.kind]}
              unit={stop.kind === "EVENTS" ? t("streams.stop.eventsUnit") : "min"}
              invalid={Boolean(error)}
              onChange={(value) => onChange({ ...stop, value })}
            />
          </div>
        )}
      </div>
      {error ? (
        <span className="text-xs text-danger">{error}</span>
      ) : (
        estimate && <span className="text-xs text-fg-subtle">{estimate}</span>
      )}
    </div>
  );
}
