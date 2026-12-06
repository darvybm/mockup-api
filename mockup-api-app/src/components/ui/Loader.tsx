import loaderUrl from "@/assets/brand/loader.svg";
import { cn } from "@/lib/cn";

interface LoaderProps {
  /** Text announced to screen readers. */
  label: string;
  className?: string;
}

/** Animated brand mark. It already honors dark mode and reduced-motion preferences. */
export function Loader({ label, className }: LoaderProps) {
  return (
    // <output> is announced as a live status region by screen readers.
    <output className={cn("inline-flex", className)}>
      <img src={loaderUrl} alt="" className="size-full" />
      <span className="sr-only">{label}</span>
    </output>
  );
}

/** Centered loader that fills the viewport, for pages that cannot render anything yet. */
export function FullPageLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Loader label={label} className="size-12" />
    </div>
  );
}
