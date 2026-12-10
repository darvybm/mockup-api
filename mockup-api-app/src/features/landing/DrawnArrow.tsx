import { cn } from "@/lib/cn";

/**
 * The brand stroke under the headline: three dots, then a line that turns down into an arrow,
 * echoing the logo. The dots pop in and the line draws itself once, on load. The view box is cropped
 * to the drawing, so its edges line up with whatever it is placed under.
 */
export function DrawnArrow({ className }: { className?: string }) {
  return (
    <svg
      viewBox="2.4 0 307.3 56"
      fill="none"
      aria-hidden
      className={cn("overflow-visible text-brand", className)}
    >
      {[6, 20, 34].map((cx, index) => (
        <circle
          key={cx}
          cx={cx}
          cy={12}
          r={3.6}
          fill="currentColor"
          className="animate-pop-in"
          style={{ animationDelay: `${200 + index * 90}ms`, transformOrigin: `${cx}px 12px` }}
        />
      ))}
      <path
        d="M48 12H284a14 14 0 0 1 14 14v18"
        pathLength={1}
        stroke="currentColor"
        strokeWidth={5.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1"
        className="animate-draw"
        style={{ animationDelay: "480ms" }}
      />
      <path
        d="M289 37l9 9 9-9"
        pathLength={1}
        stroke="currentColor"
        strokeWidth={5.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="1"
        className="animate-draw"
        style={{ animationDelay: "1350ms", animationDuration: "350ms" }}
      />
    </svg>
  );
}

/**
 * Large, faint version of the brand stroke. It starts at the bottom left, sweeps under the text,
 * climbs between the text and the console preview and ends with an arrow above the preview,
 * pointing at the product.
 *
 * Its coordinates are the hero content box in pixels (1200 wide, text column 520, preview window
 * from x = 632, y = 72), so the arrow stays above the preview at any screen width. It only shows
 * in the two-column layout.
 */
export function BackgroundStroke() {
  return (
    <svg
      width="1200"
      height="728"
      viewBox="0 0 1200 728"
      fill="none"
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 hidden overflow-visible text-stroke-faint lg:block"
    >
      <g fill="currentColor">
        <circle cx="38" cy="690" r="8" />
        <circle cx="70" cy="676" r="8" />
        <circle cx="102" cy="662" r="8" />
      </g>
      <path
        d="M134 648C300 580 330 760 500 700C580 672 598 600 600 500C604 340 588 190 614 110C634 54 700 34 800 34C830 34 856 34 878 34"
        pathLength={1}
        strokeDasharray="1"
        stroke="currentColor"
        strokeWidth={16}
        strokeLinecap="round"
        className="animate-draw"
        style={{ animationDuration: "3s", animationDelay: "300ms" }}
      />
      <path
        d="M854 12l24 22-24 22"
        pathLength={1}
        strokeDasharray="1"
        stroke="currentColor"
        strokeWidth={16}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="animate-draw"
        style={{ animationDuration: "450ms", animationDelay: "3.2s" }}
      />
    </svg>
  );
}
