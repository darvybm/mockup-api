import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn } from "@/lib/cn";

import type { StreamSchema } from "./api";
import { RateField } from "./RateField";
import { NUMBER, rateOf } from "./stream-format";
import { useWidth } from "./stream-live";
import { StopSection } from "./StopSection";
import {
  DAY_STEP_MINUTES,
  MAX_BURST_SECONDS,
  MAX_PEAK_FACTOR,
  RATE_SCOPES,
  rateFactor,
  RHYTHM_MODES,
  rateSeries,
  rateStats,
  rhythmProblems,
  WINDOW_STEP_SECONDS,
  type RhythmMode,
  type RhythmProblem,
  type StreamRhythm,
} from "./stream-rhythm";

/** The shape of each mode, as heights from 0 to 1, drawn small like an icon. */
const MODE_SHAPES: Record<RhythmMode, readonly number[]> = {
  CONSTANT: [0.5, 0.5],
  RANDOM: [0.4, 0.85, 0.2, 0.7, 0.35, 0.95, 0.5],
  BURSTS: [0.15, 0.15, 0.9, 0.9, 0.15, 0.15, 0.9, 0.9, 0.15],
  DAILY: [0.1, 0.12, 0.25, 0.7, 0.95, 0.7, 0.25, 0.12, 0.1],
};

/** A small drawing of how a mode's rate moves, the size of an icon. */
function ModeShape({ mode, className }: { mode: RhythmMode; className: string }) {
  const values = MODE_SHAPES[mode];
  const step = 24 / (values.length - 1);
  const points = values.map((value, index) => {
    // Bursts step up and down: each pair of points shares an x.
    const x = mode === "BURSTS" ? Math.round(index / 2) * 6 : index * step;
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

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const minutesSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** How a stream's rate moves: steady, at random, in bursts or by the hour; with its preview. */
export function RhythmTab({
  schema,
  onChange,
  showErrors,
}: {
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const { rhythm, eventsPerMinute } = schema;
  // Several entities of its own: the rates can be for the whole stream or for each entity.
  const entities = schema.source === "FIELDS" ? schema.entityCount : 1;
  const problems = rhythmProblems(eventsPerMinute, rhythm, entities);
  const factor = rateFactor(rhythm, entities);
  const errorOf = (problem: RhythmProblem): string | undefined =>
    showErrors && problems.has(problem) ? t(`streams.rhythm.errors.${problem}`) : undefined;
  const set = (patch: Partial<StreamRhythm>) =>
    onChange({ ...schema, rhythm: { ...rhythm, ...patch } });
  const setRate = (value: number) => onChange({ ...schema, eventsPerMinute: value });

  // The preview always shows the whole stream.
  const series = rateSeries(eventsPerMinute, rhythm).map((value) => value * factor);
  const stats = rateStats(series);
  const daily = rhythm.mode === "DAILY";
  const labels = series.map((_, index) =>
    daily
      ? clock(index * DAY_STEP_MINUTES)
      : t("streams.rhythm.in", { time: minutesSeconds(index * WINDOW_STEP_SECONDS) }),
  );
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>();
  // With several entities: how often each one sends, or what the whole stream sends.
  const perEntity =
    entities > 1 && eventsPerMinute > 0
      ? rhythm.scope === "PER_ENTITY"
        ? t("streams.rhythm.inTotal", { rate: rateOf(eventsPerMinute * entities, t) })
        : t("streams.rhythm.perEntity", {
            seconds: NUMBER.format(Math.round((60 / eventsPerMinute) * entities * 10) / 10),
          })
      : undefined;

  const baseRate = (label: string) => (
    <RateField
      key={rhythm.mode}
      label={label}
      value={eventsPerMinute}
      onChange={setRate}
      error={errorOf("rate")}
      hint={perEntity}
    />
  );

  // Played back with the file's own times, the rhythm does not apply; it waits for the switch.
  const replay = schema.source === "REPLAY" ? schema.replay : null;
  if (replay?.timing === "ORIGINAL") {
    return (
      <section className="flex max-w-lg flex-col items-start gap-3 py-2">
        <h2 className="text-lg font-semibold tracking-tight text-balance">
          {t("streams.rhythm.replayTitle", { name: replay.name })}
        </h2>
        <p className="text-sm leading-relaxed text-fg-muted">
          {t("streams.rhythm.replayDetail", { speed: replay.speed })}
        </p>
        <Button
          variant="secondary"
          className="mt-2 rounded-xl"
          onClick={() => onChange({ ...schema, replay: { ...replay, timing: "RHYTHM" } })}
        >
          {t("streams.rhythm.useRhythm")}
        </Button>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t("streams.rhythm.mode")}</legend>
        <div className="flex flex-wrap gap-2">
          {RHYTHM_MODES.map((mode) => {
            const selected = mode === rhythm.mode;
            return (
              <label
                key={mode}
                title={t(`streams.rhythm.modes.${mode}.description`)}
                className={cn(
                  "inline-flex h-10 cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 text-sm font-medium transition-colors",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                  selected
                    ? "border-brand bg-brand-soft/40 text-brand-text"
                    : "border-line bg-surface text-fg-muted hover:border-line-strong hover:text-fg",
                )}
              >
                <input
                  type="radio"
                  name="rhythm-mode"
                  value={mode}
                  checked={selected}
                  onChange={() => set({ mode })}
                  aria-describedby={`rhythm-mode-${mode}`}
                  className="sr-only"
                />
                <ModeShape mode={mode} className="h-4 w-6 shrink-0" />
                {t(`streams.rhythm.modes.${mode}.label`)}
                <span id={`rhythm-mode-${mode}`} className="sr-only">
                  {t(`streams.rhythm.modes.${mode}.description`)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section className="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card">
          {entities > 1 && (
            <div className="flex flex-col gap-2 border-b border-line pb-5">
              <span aria-hidden className="text-sm font-medium">
                {t("streams.rhythm.scope")}
              </span>
              <div className="flex">
                <SegmentedControl
                  legend={t("streams.rhythm.scope")}
                  name="rhythm-scope"
                  value={rhythm.scope}
                  onChange={(scope) => set({ scope })}
                  options={RATE_SCOPES.map((option) => ({
                    value: option,
                    label: t(`streams.rhythm.scopes.${option}`, { count: entities }),
                  }))}
                />
              </div>
              {errorOf("total") && <span className="text-xs text-danger">{errorOf("total")}</span>}
            </div>
          )}
          {rhythm.mode === "CONSTANT" && baseRate(t("streams.rhythm.rate"))}

          {rhythm.mode === "RANDOM" && (
            <>
              <RateField
                label={t("streams.rhythm.min")}
                value={rhythm.minPerMinute}
                onChange={(minPerMinute) => set({ minPerMinute })}
                error={errorOf("minPerMinute") ?? errorOf("range")}
              />
              <RateField
                label={t("streams.rhythm.max")}
                value={rhythm.maxPerMinute}
                onChange={(maxPerMinute) => set({ maxPerMinute })}
                error={errorOf("maxPerMinute")}
              />
            </>
          )}

          {rhythm.mode === "BURSTS" && (
            <>
              {baseRate(t("streams.rhythm.between"))}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("streams.rhythm.every")} error={errorOf("burstEverySeconds")}>
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={rhythm.burstEverySeconds}
                      onChange={(burstEverySeconds) => set({ burstEverySeconds })}
                      min={2}
                      max={MAX_BURST_SECONDS}
                      unit="s"
                      invalid={control["aria-invalid"]}
                    />
                  )}
                </Field>
                <Field label={t("streams.rhythm.lasts")} error={errorOf("burstSeconds")}>
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={rhythm.burstSeconds}
                      onChange={(burstSeconds) => set({ burstSeconds })}
                      min={1}
                      max={MAX_BURST_SECONDS}
                      unit="s"
                      invalid={control["aria-invalid"]}
                    />
                  )}
                </Field>
              </div>
              <RateField
                label={t("streams.rhythm.burstRate")}
                value={rhythm.burstPerMinute}
                onChange={(burstPerMinute) => set({ burstPerMinute })}
                error={errorOf("burstPerMinute")}
              />
            </>
          )}

          {daily && (
            <>
              {baseRate(t("streams.rhythm.quiet"))}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("streams.rhythm.peakHour")}>
                  {(control) => (
                    <Select
                      {...control}
                      value={String(rhythm.peakHour)}
                      onValueChange={(value) => set({ peakHour: Number(value) })}
                      options={HOURS.map((hour) => ({
                        value: String(hour),
                        label: clock(hour * 60),
                      }))}
                      className="w-full"
                    />
                  )}
                </Field>
                <Field label={t("streams.rhythm.peakFactor")} error={errorOf("peakFactor")}>
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={rhythm.peakFactor}
                      onChange={(peakFactor) => set({ peakFactor })}
                      min={1}
                      max={MAX_PEAK_FACTOR}
                      step={0.5}
                      unit="×"
                      invalid={control["aria-invalid"]}
                    />
                  )}
                </Field>
              </div>
            </>
          )}

          <StopSection
            stop={rhythm.stop}
            onChange={(stop) => set({ stop })}
            perSecond={stats.average}
            error={errorOf("stop")}
          />
        </section>

        <section className="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card">
          <span className="text-sm font-semibold text-fg">
            {daily ? t("streams.rhythm.day") : t("streams.rhythm.next")}
          </span>
          <div ref={chartRef} className="h-48">
            {chartWidth > 0 && (
              <Sparkline
                values={series}
                labels={labels}
                formatValue={(value) => t("streams.rate.perSecond", { count: value })}
                label={daily ? t("streams.rhythm.day") : t("streams.rhythm.next")}
                width={chartWidth}
                height={192}
                scale="zero"
                muted={problems.size > 0}
              />
            )}
          </div>
          <div
            aria-hidden
            className="-mt-3 flex justify-between font-mono text-[11px] text-fg-subtle tabular-nums"
          >
            {(daily
              ? ["00:00", "06:00", "12:00", "18:00", "24:00"]
              : [t("streams.ago.now"), "2:30", "5:00", "7:30", "10:00"]
            ).map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t border-line pt-4">
            {[
              {
                label: t("streams.rhythm.average"),
                value: t("streams.rate.perSecond", { count: NUMBER.format(stats.average) }),
              },
              {
                label: t("streams.rhythm.peak"),
                value: t("streams.rate.perSecond", { count: NUMBER.format(stats.peak) }),
              },
              { label: t("streams.rhythm.perHour"), value: NUMBER.format(stats.perHour) },
            ].map((stat) => (
              <div key={stat.label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-fg-subtle">{stat.label}</dt>
                <dd className="text-lg leading-none font-semibold tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
