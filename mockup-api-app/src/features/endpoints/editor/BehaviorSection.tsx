import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";

import { FAILURE_CODES, reasonOf } from "./constants";
import { LIMITS, type EndpointFormValues } from "./endpoint-form";
import { Section } from "./Section";

const percent = (value: number, max: number) => `${(value / max) * 100}%`;

/** Simulated latency (a random delay between a minimum and a maximum) and simulated failures. */
export function BehaviorSection({ index, error }: { index: number; error: string | undefined }) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<EndpointFormValues>();
  const [min, max, rate] = useWatch({
    control,
    name: [
      `responses.${index}.delayMinMs`,
      `responses.${index}.delayMaxMs`,
      `responses.${index}.failureRate`,
    ],
  });
  const set = (name: "delayMinMs" | "delayMaxMs" | "failureRate", value: number) =>
    setValue(`responses.${index}.${name}`, value, { shouldDirty: true, shouldValidate: true });
  // A fixed latency is a range whose ends are equal; the mode starts from the saved values.
  const [mode, setMode] = useState<"fixed" | "random">(min === max ? "fixed" : "random");
  const setFixed = (value: number) => {
    set("delayMinMs", value);
    set("delayMaxMs", value);
  };
  const switchMode = (next: "fixed" | "random") => {
    setMode(next);
    if (next === "fixed") {
      setFixed(min);
    } else if (min === max) {
      set("delayMaxMs", Math.min(LIMITS.delay, min + 300));
    }
  };

  return (
    <Section title={t("editor.behavior.title")}>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-medium">{t("editor.behavior.latency")}</span>
            <span className="font-mono text-sm text-brand-text tabular-nums">
              {mode === "fixed" || min === max
                ? t("editor.behavior.fixedValue", { ms: min })
                : t("editor.behavior.rangeValue", { min, max })}
            </span>
          </div>
          <div className="relative h-[18px]">
            <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-subtle" />
            <span
              className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand"
              style={
                mode === "fixed"
                  ? { left: 0, width: percent(min, LIMITS.delay) }
                  : {
                      left: percent(min, LIMITS.delay),
                      right: `calc(100% - ${percent(max, LIMITS.delay)})`,
                    }
              }
            />
            {mode === "fixed" ? (
              <input
                type="range"
                min={0}
                max={LIMITS.delay}
                step={10}
                value={min}
                onChange={(event) => setFixed(Number(event.target.value))}
                aria-label={t("editor.behavior.latency")}
                className="range-thumb absolute inset-0 w-full"
              />
            ) : (
              <>
                <input
                  type="range"
                  min={0}
                  max={LIMITS.delay}
                  step={10}
                  value={min}
                  onChange={(event) => set("delayMinMs", Math.min(Number(event.target.value), max))}
                  aria-label={t("editor.behavior.minDelay")}
                  className="range-thumb absolute inset-0 w-full"
                />
                <input
                  type="range"
                  min={0}
                  max={LIMITS.delay}
                  step={10}
                  value={max}
                  onChange={(event) => set("delayMaxMs", Math.max(Number(event.target.value), min))}
                  aria-label={t("editor.behavior.maxDelay")}
                  className="range-thumb absolute inset-0 w-full"
                />
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            <span className="inline-flex h-9 items-center rounded-lg bg-subtle p-0.5 text-xs">
              {(["fixed", "random"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={mode === option}
                  onClick={() => switchMode(option)}
                  className={cn(
                    "rounded-md px-2.5 py-1 transition-colors",
                    mode === option
                      ? "bg-surface font-medium text-fg shadow-card"
                      : "text-fg-muted hover:text-fg",
                  )}
                >
                  {t(`editor.behavior.mode.${option}`)}
                </button>
              ))}
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-3">
              {mode === "fixed" ? (
                <label className="flex items-center gap-2">
                  {t("editor.behavior.fixed")}
                  <input
                    type="number"
                    min={0}
                    max={LIMITS.delay}
                    value={min}
                    onChange={(event) => setFixed(Number(event.target.value))}
                    className="h-9 w-24 rounded-lg border border-line bg-canvas px-2.5 font-mono text-sm text-fg outline-none focus:border-brand"
                  />
                </label>
              ) : (
                <>
                  <label className="flex items-center gap-2">
                    {t("editor.behavior.min")}
                    <input
                      type="number"
                      min={0}
                      max={LIMITS.delay}
                      value={min}
                      onChange={(event) => set("delayMinMs", Number(event.target.value))}
                      className="h-9 w-20 rounded-lg border border-line bg-canvas px-2.5 font-mono text-sm text-fg outline-none focus:border-brand"
                    />
                  </label>
                  <label className="flex items-center gap-2">
                    {t("editor.behavior.max")}
                    <input
                      type="number"
                      min={0}
                      max={LIMITS.delay}
                      value={max}
                      onChange={(event) => set("delayMaxMs", Number(event.target.value))}
                      className="h-9 w-20 rounded-lg border border-line bg-canvas px-2.5 font-mono text-sm text-fg outline-none focus:border-brand"
                    />
                  </label>
                </>
              )}
            </span>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-medium">{t("editor.behavior.failures")}</span>
            <span className="font-mono text-sm text-danger tabular-nums">{rate} %</span>
          </div>
          <div className="relative h-[18px]">
            <span className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-subtle" />
            <span
              className="absolute top-1/2 left-0 h-1.5 -translate-y-1/2 rounded-full bg-danger/70"
              style={{ width: percent(rate, 100) }}
            />
            <input
              type="range"
              min={0}
              max={100}
              value={rate}
              onChange={(event) => set("failureRate", Number(event.target.value))}
              aria-label={t("editor.behavior.failureRate")}
              className="range-thumb absolute inset-0 w-full"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
            {t("editor.behavior.answerWith")}
            <Controller
              control={control}
              name={`responses.${index}.failureStatusCode`}
              render={({ field }) => (
                <Select
                  aria-label={t("editor.behavior.failureStatus")}
                  value={String(field.value)}
                  onValueChange={(value) => field.onChange(Number(value))}
                  options={FAILURE_CODES.map((code) => ({
                    value: String(code),
                    label: `${code} ${reasonOf(code)}`.trim(),
                  }))}
                  className="h-9 w-64 rounded-lg font-mono"
                />
              )}
            />
            {t("editor.behavior.whenFails")}
          </div>
        </div>
      </div>
    </Section>
  );
}
