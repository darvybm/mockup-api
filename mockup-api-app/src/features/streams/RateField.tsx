import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Field } from "@/components/ui/Field";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";

type RateUnit = "second" | "minute";

/**
 * A rate typed in events a second or a minute, whichever reads better, and kept in events a
 * minute. A rate that is not whole seconds starts in minutes.
 */
export function RateField({
  label,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  /** Events a minute. */
  value: number;
  onChange: (eventsPerMinute: number) => void;
  error?: string | undefined;
  hint?: string;
}) {
  const { t } = useTranslation();
  const [unit, setUnit] = useState<RateUnit>(value >= 60 && value % 60 === 0 ? "second" : "minute");
  const shown = unit === "second" ? value / 60 : value;

  return (
    <Field label={label} error={error} hint={hint}>
      {(control) => (
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
          <NumberInput
            id={control.id}
            value={shown}
            onChange={(next) => onChange(unit === "second" ? next * 60 : next)}
            min={1}
            max={unit === "second" ? 1000 : 60_000}
            invalid={error !== undefined}
          />
          <Select
            value={unit}
            onValueChange={(next) => {
              setUnit(next);
              // Whole seconds only: a rate in minutes rounds to the nearest one.
              if (next === "second") onChange(Math.max(60, Math.round(value / 60) * 60));
            }}
            aria-label={t("streams.create.rateUnit")}
            options={[
              { value: "second", label: t("streams.create.perSecond") },
              { value: "minute", label: t("streams.create.perMinute") },
            ]}
          />
        </div>
      )}
    </Field>
  );
}
