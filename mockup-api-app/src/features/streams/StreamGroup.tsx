import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconChevronDown } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { cn } from "@/lib/cn";

/** A titled group of a tab that folds, with its help behind a "?". */
export function Group({
  title,
  help,
  count,
  action,
  defaultOpen = true,
  children,
}: {
  title: string;
  help: string;
  /** How many it holds, next to the title. */
  count: number;
  action?: ReactNode;
  /** Advanced groups start folded while they hold nothing. */
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-1.5 text-sm font-medium">
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            className="-ml-1 inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 whitespace-nowrap transition-colors hover:bg-subtle"
          >
            <IconChevronDown
              className={cn("size-4 text-fg-subtle transition-transform", !open && "-rotate-90")}
              aria-hidden
            />
            {title}
            <span className="rounded-full bg-subtle px-1.5 text-xs font-normal text-fg-muted tabular-nums">
              {count}
            </span>
          </button>
          <HelpHint label={t("streams.chaos.about", { name: title })}>{help}</HelpHint>
        </h2>
        {open && action}
      </div>
      {open && children}
    </section>
  );
}
