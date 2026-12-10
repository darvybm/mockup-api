import { cn } from "@/lib/cn";

const LINE = "bg-[rgb(115_115_115/0.22)]";

/** The small "+" that marks where two guide lines cross. Position it with `className`. */
export function FrameCross({ className }: { className: string }) {
  return (
    <span aria-hidden className={cn("absolute size-3", className)}>
      <span className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-[rgb(160_160_160/0.6)]" />
      <span className="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-[rgb(160_160_160/0.6)]" />
    </span>
  );
}

/**
 * Horizontal rule between landing blocks. It spans from one vertical guide line to the other
 * (the parent adds `sm:px-8` inside the frame, hence the negative margins) and marks both
 * crossings with a small "+", like a layout grid.
 */
export function FrameDivider() {
  return (
    <div aria-hidden className="relative hidden h-px sm:-mx-8 sm:block">
      <span className={cn("absolute inset-0", LINE)} />
      <FrameCross className="top-1/2 left-0 -translate-1/2" />
      <FrameCross className="top-1/2 right-0 translate-x-1/2 -translate-y-1/2" />
    </div>
  );
}

/**
 * Vertical rule between two side-by-side blocks, joining the horizontal rules above and below
 * (`gapClass` pulls it across the parent's gap). Large screens only.
 */
export function FrameColumnDivider({ gapClass }: { gapClass: string }) {
  return (
    <div aria-hidden className={cn("absolute left-1/2 hidden w-px lg:block", gapClass)}>
      <span className={cn("absolute inset-0", LINE)} />
      <FrameCross className="top-0 left-1/2 -translate-1/2" />
      <FrameCross className="bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2" />
    </div>
  );
}
