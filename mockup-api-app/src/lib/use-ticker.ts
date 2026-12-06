import { useEffect, useEffectEvent } from "react";

import { useReducedMotion } from "./use-reduced-motion";

/**
 * Calls `tick` every `ms` milliseconds while `active` is true and the visitor allows motion.
 * The latest callback is used each time, so passing a new function on every render does not
 * restart the timer.
 */
export function useTicker(active: boolean, ms: number, tick: () => void): void {
  const reducedMotion = useReducedMotion();
  const onTick = useEffectEvent(tick);

  useEffect(() => {
    if (!active || reducedMotion) {
      return undefined;
    }
    const timer = setInterval(() => onTick(), ms);
    return () => clearInterval(timer);
  }, [active, ms, reducedMotion]);
}
