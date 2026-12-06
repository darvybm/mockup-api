import type { ReactNode } from "react";

/** Keyboard key, as in shortcut hints. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line bg-surface px-1 font-mono text-[11px] text-fg-subtle">
      {children}
    </kbd>
  );
}
