/**
 * The two vertical guide lines of the landing. Every section renders them at the same position
 * (the padding of the shared frame, --container-frame) and in a neutral tone that reads on light and dark
 * backgrounds, so they look like one continuous pair from top to bottom.
 */
export function FrameLines() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden sm:block">
      <div className="relative mx-auto h-full max-w-frame">
        <span className="absolute inset-y-0 left-6 w-px bg-[rgb(115_115_115/0.22)]" />
        <span className="absolute inset-y-0 right-6 w-px bg-[rgb(115_115_115/0.22)]" />
      </div>
    </div>
  );
}
