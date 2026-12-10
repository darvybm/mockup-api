import { Popover } from "radix-ui";
import type { ReactNode } from "react";

import { IconHelp } from "@/components/icons";

/**
 * A small "?" next to a control that opens a short explanation on demand, instead of
 * explanatory text in the page.
 */
export function HelpHint({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        className="grid size-6 place-items-center rounded-full text-fg-subtle transition-colors hover:bg-subtle hover:text-brand data-[state=open]:bg-subtle data-[state=open]:text-brand"
      >
        <IconHelp className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-50 max-w-80 rounded-xl border border-line bg-surface p-4 text-sm leading-relaxed text-fg-muted shadow-overlay data-[state=open]:animate-pop-in"
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
