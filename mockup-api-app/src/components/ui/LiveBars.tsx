import { cn } from "@/lib/cn";

/** Heights of the bars when they hold still: stopped, or for those who prefer less motion. */
const STILL_HEIGHTS = ["h-[45%]", "h-full", "h-[65%]"];
const REDUCED_HEIGHTS = ["motion-reduce:h-[45%]", "motion-reduce:h-full", "motion-reduce:h-[65%]"];
const BAR_DELAYS = ["0s", "-0.6s", "-1.2s"];
const TONES = { success: "bg-success", brand: "bg-brand" } as const;

/**
 * Three small bars that rise and fall slowly while something is live or under way, and hold
 * still, gray, when it is not. The calm replacement for a pulsing dot.
 */
export function LiveBars({
  live = true,
  tone = "success",
  className,
}: {
  live?: boolean;
  /** Green for something live; the brand color for something under way, such as a request. */
  tone?: keyof typeof TONES;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("inline-flex h-3 shrink-0 items-end gap-[2px]", className)}>
      {BAR_DELAYS.map((delay, index) => (
        <span
          key={delay}
          style={live ? { animationDelay: delay } : undefined}
          className={cn(
            "w-[3px] origin-bottom rounded-full",
            live
              ? cn(
                  "h-full animate-live-bar motion-reduce:animate-none",
                  TONES[tone],
                  REDUCED_HEIGHTS[index],
                )
              : cn("bg-fg-subtle", STILL_HEIGHTS[index]),
          )}
        />
      ))}
    </span>
  );
}
