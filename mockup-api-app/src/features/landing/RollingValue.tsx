import { useState } from "react";

import { cn } from "@/lib/cn";

/** Text that changes like an odometer: the old value rolls up and out as the new one rolls in. */
export function RollingValue({ value, className }: { value: string; className?: string }) {
  const [shown, setShown] = useState({ current: value, previous: null as string | null });
  // Adjusting state while rendering keeps the outgoing value on screen in the same frame.
  if (shown.current !== value) {
    setShown({ current: value, previous: shown.current });
  }
  return (
    <span className={cn("inline-grid overflow-hidden", className)}>
      {shown.previous !== null && (
        <span
          key={`out-${shown.previous}-${shown.current}`}
          className="col-start-1 row-start-1 animate-roll-out"
        >
          {shown.previous}
        </span>
      )}
      <span
        key={`in-${shown.current}`}
        className={cn("col-start-1 row-start-1", shown.previous !== null && "animate-roll-in")}
      >
        {shown.current}
      </span>
    </span>
  );
}
