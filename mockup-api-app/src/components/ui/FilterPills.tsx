import { cn } from "@/lib/cn";

export interface FilterPill<T extends string> {
  value: T;
  label: string;
  /** Background class of the dot before the label, such as "bg-success". */
  dot?: string;
  count?: number;
}

/**
 * The single-choice filter of every list toolbar, as quiet tabs: the chosen one in semibold with
 * an orange line under it, the counts in gray, no boxes. Inside a FilterBar the line sits on the
 * bar's own rule; with many options the row scrolls sideways.
 */
export function FilterPills<T extends string>({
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
  options: readonly FilterPill<T>[];
}) {
  return (
    <fieldset className="scrollbar-none flex min-w-0 gap-6 overflow-x-auto overflow-y-hidden">
      <legend className="sr-only">{legend}</legend>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 text-sm whitespace-nowrap transition-colors",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
              selected ? "font-semibold text-fg" : "text-fg-muted hover:text-fg",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={selected}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.dot && <span aria-hidden className={cn("size-1.5 rounded-full", option.dot)} />}
            {option.label}
            {option.count !== undefined && (
              <span className="text-[13px] font-normal text-fg-subtle tabular-nums">
                {option.count}
              </span>
            )}
            {selected && (
              <span
                aria-hidden
                className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-brand"
              />
            )}
          </label>
        );
      })}
    </fieldset>
  );
}
