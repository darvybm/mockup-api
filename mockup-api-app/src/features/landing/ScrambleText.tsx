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
  /** Also decodes the first value, starting from random characters, instead of showing it as is. */
  decodeOnMount?: boolean;
  className?: string;
}

/**
 * Text that "decodes" into its new value: when `value` changes, random characters settle into
 * the new ones from left to right. Shows the value directly when motion is reduced.
 */
export function ScrambleText({
  value,
  delayMs = 0,
  decodeOnMount = false,
  className,
}: ScrambleTextProps) {
  const reducedMotion = useReducedMotion();
  const [frame, setFrame] = useState<string | null>(() => (decodeOnMount ? scramble(value) : null));
  const shown = useRef(decodeOnMount ? "" : value);

  useEffect(() => {
    if (reducedMotion || shown.current === value) {
      return undefined;
    }
    let animation = 0;
    const timer = setTimeout(() => {
      // Marked as shown only once it starts, so an effect cancelled before then (as React's strict
      // mode does in development) runs again instead of leaving the scramble frozen.
      shown.current = value;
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

  return <span className={className}>{reducedMotion ? value : (frame ?? value)}</span>;
}

/** The value with every changeable character replaced by a random glyph. */
function scramble(value: string): string {
  return Array.from(value)
    .map((char) =>
      STABLE.has(char) ? char : (GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? char),
    )
    .join("");
}
