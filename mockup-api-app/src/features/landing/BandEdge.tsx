import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";

import { FrameLines } from "./FrameLines";

/** Background of the dark band; the curves are filled with it so they read as its edge. */
export const BAND_COLOR = "#1C2026";

const CURVES = {
  // A gentle rise from the left that settles towards the right.
  top: "M0 84 C320 44 640 28 960 36 C1180 42 1320 38 1440 30",
  // Mirrors the top edge so the band closes with the same rhythm.
  bottom: "M1440 12 C1120 52 800 68 480 60 C260 54 120 58 0 66",
} as const;

const FILLS = {
  top: `${CURVES.top} V96 H0 Z`,
  bottom: `${CURVES.bottom} V0 H1440 Z`,
} as const;

/**
 * Curved edge where the light page meets the dark band, instead of a straight cut. It takes its
 * own space (it does not overlap the neighbouring section); its background matches the light
 * side. A thin brand stroke draws itself along the curve when it comes into view.
 */
export function BandEdge({ side }: { side: "top" | "bottom" }) {
  const { ref, inView } = useInView<HTMLDivElement>(0.5);

  return (
    <div
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none relative h-8 sm:h-12 lg:h-14",
        // The hero ends in its warm tint; the section after the band uses the page background.
        side === "top" ? "bg-warm" : "bg-canvas",
      )}
    >
      <svg viewBox="0 0 1440 96" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path d={FILLS[side]} fill={BAND_COLOR} />
        <path
          d={CURVES[side]}
          fill="none"
          stroke="rgb(240 129 79 / 0.5)"
          strokeWidth={1.5}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          pathLength={1}
          strokeDasharray="1"
          className={inView ? "animate-draw" : "opacity-0"}
          style={{ animationDuration: "1.8s" }}
        />
      </svg>
      <FrameLines />
    </div>
  );
}
