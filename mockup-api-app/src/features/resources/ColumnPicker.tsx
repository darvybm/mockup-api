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

/**
 * Chooses which columns the data table shows: a quiet menu with a box per column, several at once.
 * The fixed column (the id) always stays.
 */
export function ColumnPicker({
  columns,
  fixed,
  hidden,
  onToggle,
  onShowAll,
}: {
  columns: readonly string[];
  /** The column that cannot be hidden. */
  fixed: string;
  hidden: ReadonlySet<string>;
  onToggle: (column: string) => void;
  onShowAll: () => void;
}) {
  const { t } = useTranslation();
  const hiddenCount = columns.filter((column) => hidden.has(column)).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm whitespace-nowrap text-fg-muted transition-colors",
          "hover:bg-subtle hover:text-fg focus-visible:outline-2 focus-visible:outline-brand",
          "data-[state=open]:bg-subtle data-[state=open]:text-fg",
        )}
      >
        {t("resources.data.columnPicker")}
        {hiddenCount > 0 && (
          <span className="text-fg-subtle tabular-nums">
            {t("resources.data.columnsShown", {
              shown: columns.length - hiddenCount,
              total: columns.length,
            })}
          </span>
        )}
        <IconChevronDown className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 min-w-52 overflow-y-auto">
        {columns.map((column) => {
          const on = !hidden.has(column);
          const locked = column === fixed;
          return (
            <MenuPrimitive.CheckboxItem
              key={column}
              checked={on}
              disabled={locked}
              // The menu stays open, so several columns are changed in one go.
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => onToggle(column)}
              className="flex h-9 cursor-pointer items-center gap-3 rounded-lg px-2.5 text-sm outline-none select-none data-disabled:cursor-default data-disabled:opacity-60 data-highlighted:bg-subtle"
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
              <span className="truncate font-mono text-[13px]">{column}</span>
            </MenuPrimitive.CheckboxItem>
          );
        })}
        {hiddenCount > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onShowAll}>
              {t("resources.data.showAllColumns")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
