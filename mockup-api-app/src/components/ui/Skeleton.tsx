import { cn } from "@/lib/cn";

/** Gray placeholder that pulses while content loads; size it with classes. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-md bg-subtle", className)} />;
}
