import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

/** A number input with a unit on the right. */
export function NumberInput({
  id,
  value,
  onChange,
  min,
  max,
  unit,
  invalid,
  step = 1,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  unit?: string;
  invalid: boolean;
  step?: number;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        aria-invalid={invalid}
        className={cn("tabular-nums", unit && "pr-12")}
      />
      {unit && (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-fg-subtle">
          {unit}
        </span>
      )}
    </div>
  );
}
