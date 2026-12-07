import { HTTP_METHODS, type HttpMethod } from "@/features/endpoints/api";
import { cn } from "@/lib/cn";

import { METHOD_SOFT } from "./endpoint-styles";

/** Toggles for HTTP methods, in their colors; none selected means every method. */
export function MethodFilter({
  legend,
  selected,
  onToggle,
}: {
  legend: string;
  selected: readonly HttpMethod[];
  onToggle: (method: HttpMethod) => void;
}) {
  return (
    <fieldset className="flex flex-wrap gap-1.5">
      <legend className="sr-only">{legend}</legend>
      {HTTP_METHODS.map((method) => {
        const on = selected.includes(method);
        return (
          <label
            key={method}
            className={cn(
              "flex h-9 cursor-pointer items-center rounded-lg border px-3 font-mono text-xs font-semibold transition-colors",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
              on
                ? cn("border-transparent", METHOD_SOFT[method])
                : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
            )}
          >
            <input
              type="checkbox"
              checked={on}
              onChange={() => onToggle(method)}
              className="sr-only"
            />
            {method}
          </label>
        );
      })}
    </fieldset>
  );
}
