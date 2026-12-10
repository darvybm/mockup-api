import type { ComponentType, SVGProps } from "react";

import { cn } from "@/lib/cn";

export interface Segment<T extends string> {
  value: T;
  label: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  disabled?: boolean;
  /** Why it cannot be chosen, on hover. */
  title?: string;
}

/** Two or three views of the same thing, side by side; the chosen one is raised. */
export function SegmentedControl<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
}: {
  legend: string;
  /** Radio group name, unique on the page. */
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly Segment<T>[];
}) {
  return (
    <fieldset className="flex h-10 gap-1 rounded-xl bg-subtle p-1">
      <legend className="sr-only">{legend}</legend>
      {options.map(({ value: option, label, icon: Icon, disabled, title }) => {
        const selected = option === value;
        return (
          <label
            key={option}
            title={title}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
              "has-focus-visible:outline-2 has-focus-visible:outline-brand",
              selected ? "bg-surface text-fg shadow-card" : "text-fg-muted hover:text-fg",
              disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {Icon && <Icon className="size-4" aria-hidden />}
            {label}
          </label>
        );
      })}
    </fieldset>
  );
}
