/** Page numbers to show around the current one; null marks a jump. */
export function pageWindow(page: number, totalPages: number): Array<number | null> {
  const pages = new Set(
    [0, totalPages - 1, page - 1, page, page + 1].filter((at) => at >= 0 && at < totalPages),
  );
  const sorted = [...pages].toSorted((a, b) => a - b);
  return sorted.flatMap((at, index) => {
    const previous = sorted[index - 1];
    if (previous === undefined || at - previous === 1) return [at];
    // A jump of one page shows that page instead of a gap.
    return at - previous === 2 ? [previous + 1, at] : [null, at];
  });
}
