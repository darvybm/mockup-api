import { useEffect, useRef, useState } from "react";

import { useReducedMotion } from "@/lib/use-reduced-motion";

const GLYPHS = "abcdefghijklmnopqrstuvwxyz0123456789@.-+";
const DURATION_MS = 650;

/** Characters kept as they are while scrambling, so the shape of the value stays readable. */
const STABLE = new Set([" ", '"', "-", ".", "+", "@", ":"]);

interface ScrambleTextProps {
  value: string;
  /** Waits this long before decoding, to cascade several values. */
  delayMs?: number;
  className?: string;
}

/**
 * Text that "decodes" into its new value: when `value` changes, random characters settle into
 * the new ones from left to right. Shows the value directly when motion is reduced.
 */
export function ScrambleText({ value, delayMs = 0, className }: ScrambleTextProps) {
  const reducedMotion = useReducedMotion();
  const [frame, setFrame] = useState<string | null>(null);
  const shown = useRef(value);

  useEffect(() => {
    if (reducedMotion || shown.current === value) {
      return undefined;
    }
    shown.current = value;
    let animation = 0;
    const timer = setTimeout(() => {
      const start = performance.now();
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / DURATION_MS);
        const settled = Math.floor(progress * value.length);
        // Array.from keeps accented letters (á, í...) as single characters.
        const text = Array.from(value)
          .map((char, index) =>
            index < settled || STABLE.has(char)
              ? char
              : (GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? char),
          )
          .join("");
        setFrame(progress < 1 ? text : null);
        if (progress < 1) {
          animation = requestAnimationFrame(tick);
        }
      };
      animation = requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(animation);
    };
  }, [delayMs, reducedMotion, value]);

  return <span className={className}>{frame ?? value}</span>;
}
