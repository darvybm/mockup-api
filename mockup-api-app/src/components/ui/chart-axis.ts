/** A round step near span / count: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(span: number, count: number, whole: boolean) {
  const raw = span / Math.max(count, 1);
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  // Whole values get whole steps: never 2.5, never below 1.
  const factors = whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  const step = (factors.find((factor) => factor * power >= raw) ?? 10) * power;
  return whole ? Math.max(1, step) : step;
}

/** The axis' bounds and round ticks for some values: from zero, or fitted to them. */
export function axisOf(values: readonly number[], scale: "zero" | "range", count = 4) {
  const max = Math.max(...values);
  const min = scale === "zero" ? 0 : Math.min(...values);
  const step = niceStep(max - min || Math.abs(max) || 1, count, values.every(Number.isInteger));
  const low = scale === "zero" ? 0 : Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  // Some room above the highest value, so the line never runs along the top edge.
  if (high - max < step * 0.25) high += step;
  if (high <= low) high = low + step;
  const ticks: number[] = [];
  for (let tick = low; tick <= high + step / 2; tick += step) {
    ticks.push(Math.round(tick * 1e6) / 1e6);
  }
  return { low, high, ticks };
}
