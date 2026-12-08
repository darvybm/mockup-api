/** A round step near span / count: 1, 2, 2.5 or 5 times a power of ten. */
function niceStep(span: number, count: number) {
  const raw = span / Math.max(count, 1);
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw) ?? 10;
  return step * power;
}

/** The axis' bounds and round ticks for some values: from zero, or fitted to them. */
export function axisOf(values: readonly number[], scale: "zero" | "range", count = 4) {
  const max = Math.max(...values);
  const min = scale === "zero" ? 0 : Math.min(...values);
  const step = niceStep(max - min || Math.abs(max) || 1, count);
  const low = scale === "zero" ? 0 : Math.floor(min / step) * step;
  let high = Math.ceil(max / step) * step;
  if (high <= low) high = low + step;
  const ticks: number[] = [];
  for (let tick = low; tick <= high + step / 2; tick += step) {
    ticks.push(Math.round(tick * 1e6) / 1e6);
  }
  return { low, high, ticks };
}
