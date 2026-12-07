import { cn } from "@/lib/cn";

export interface FilterPill<T extends string> {
  value: T;
  label: string;
  /** Background class of the dot before the label, such as "bg-success". */
  dot?: string;
  count?: number;
}

/** A single-choice filter of list toolbars, as round pills; the chosen one is filled. */
export function FilterPills<T extends string>({
  legend,
  name,
  value,
  onChange,
  options,
  size = "md",
}: {
  legend: string;
  /** Radio group name, unique on the page. */
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly FilterPill<T>[];
  /** "sm" is 36px high, for compact toolbars. */
  size?: "sm" | "md";
}) {
  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-full border text-sm font-medium transition-colors",
              size === "sm" ? "h-9 px-3.5" : "h-11 px-4",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
              selected
                ? "border-fg bg-fg text-canvas"
                : "border-line bg-surface text-fg hover:border-line-strong",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.dot && <span aria-hidden className={cn("size-2 rounded-full", option.dot)} />}
            {option.label}
            {option.count !== undefined && (
              <span className={cn("tabular-nums", selected ? "text-canvas/60" : "text-fg-subtle")}>
                {option.count}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
