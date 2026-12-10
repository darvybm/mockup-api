import { DropdownMenu as MenuPrimitive } from "radix-ui";
import { useTranslation } from "react-i18next";

import { IconCheck, IconChevronDown } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { cn } from "@/lib/cn";

import { HTTP_METHODS, type HttpMethod } from "./api";
import { METHOD_SOFT } from "./endpoint-styles";

/** A method as the endpoint rows show it: its name on a tint of its color. */
const MethodBadge = ({ method }: { method: HttpMethod }) => (
  <span
    className={cn(
      "rounded-md px-1.5 py-0.5 font-mono text-[11px] leading-none font-semibold",
      METHOD_SOFT[method],
    )}
  >
    {method}
  </span>
);

/**
 * Filters the list by method from the toolbar: a quiet menu, like the order beside it, that shows
 * the chosen methods and opens a list to tick them, several at once.
 */
export function MethodFilter({
  legend,
  selected,
  counts,
  onToggle,
  onClear,
}: {
  legend: string;
  selected: readonly HttpMethod[];
  /** How many endpoints use each method, with the other filters applied. */
  counts: Record<HttpMethod, number>;
  onToggle: (method: HttpMethod) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const chosen = HTTP_METHODS.filter((method) => selected.includes(method));
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={legend}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm whitespace-nowrap text-fg-muted transition-colors",
          "hover:bg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-brand",
          "data-[state=open]:bg-subtle data-[state=open]:text-fg",
        )}
      >
        {t("endpoints.filters.method")}
        {chosen.length > 0 ? (
          <span className="flex items-center gap-1">
            {chosen.map((method) => (
              <MethodBadge key={method} method={method} />
            ))}
          </span>
        ) : (
          <span className="text-fg-subtle">{t("endpoints.filters.any")}</span>
        )}
        <IconChevronDown className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {HTTP_METHODS.map((method) => {
          const on = selected.includes(method);
          return (
            <MenuPrimitive.CheckboxItem
              key={method}
              checked={on}
              // The menu stays open, so several methods are ticked in one go.
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => onToggle(method)}
              className="flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm outline-none select-none data-highlighted:bg-subtle"
            >
              <span
                className={cn(
                  "grid size-4 shrink-0 place-items-center rounded-[5px] border transition-colors",
                  on ? "border-brand bg-brand text-brand-fg" : "border-line-strong",
                )}
              >
                <MenuPrimitive.ItemIndicator>
                  <IconCheck className="size-3" aria-hidden />
                </MenuPrimitive.ItemIndicator>
              </span>
              <MethodBadge method={method} />
              <span className="ml-auto text-xs text-fg-subtle tabular-nums">{counts[method]}</span>
            </MenuPrimitive.CheckboxItem>
          );
        })}
        {chosen.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onClear}>
              {t("endpoints.filters.allMethods")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
