import { useId, useState } from "react";

import { cn } from "@/lib/cn";

import { axisOf } from "./chart-axis";

export interface ChartReference {
  value: number;
  /** Short, drawn at the right end of its line, such as "máx". */
  label: string;
}

const NO_REFERENCES: readonly ChartReference[] = [];
const BOTTOM = 26;
const TOP = 10;
const RIGHT = 12;

/**
 * A line chart with its axes: round values on the left with faint guide lines, time along the
 * bottom, optional dashed reference lines, and a guide with a tooltip on hover.
 */
export function LineChart({
  values,
  labels,
  formatValue = String,
  formatTick = formatValue,
  label,
  width,
  height,
  scale = "zero",
  xTicks,
  references = NO_REFERENCES,
  muted = false,
  className,
}: {
  values: number[];
  /** One per value, for the tooltip (such as "Hace 4 s"). */
  labels: string[];
  formatValue?: (value: number) => string;
  formatTick?: (value: number) => string;
  /** Accessible summary of the whole chart. */
  label: string;
  width: number;
  height: number;
  scale?: "zero" | "range";
  /** Labels spread evenly along the bottom, from the oldest value to the newest. */
  xTicks: readonly string[];
  references?: readonly ChartReference[];
  muted?: boolean;
  className?: string;
}) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  if (values.length < 2 || width < 120) return null;

  const { low, high, ticks } = axisOf(values, scale);
  // Room on the left for the longest value label.
  const LEFT = Math.max(28, Math.max(...ticks.map((tick) => formatTick(tick).length)) * 7 + 14);
  const plotWidth = width - LEFT - RIGHT;
  const plotHeight = height - TOP - BOTTOM;
  const step = plotWidth / (values.length - 1);
  const x = (index: number) => LEFT + index * step;
  const y = (value: number) => TOP + plotHeight - ((value - low) / (high - low)) * plotHeight;
  const points = values.map((value, index): [number, number] => [x(index), y(value)]);
  const line = points
    .map(([px, py], index) => `${index === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`)
    .join(" ");
  const bottom = TOP + plotHeight;
  const area = `${line} L${points.at(-1)![0].toFixed(1)},${bottom} L${LEFT},${bottom} Z`;
  const active = hover ?? values.length - 1;
  const [activeX, activeY] = points[active]!;

  return (
    <div className={cn("relative", className)} onMouseLeave={() => setHover(null)}>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        className={cn("overflow-visible", muted ? "text-fg-subtle" : "text-brand")}
      >
        <defs>
          <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick, index) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={width - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
              stroke={index === 0 ? "var(--color-line-strong)" : "var(--color-line)"}
              strokeWidth="1"
            />
            <text
              x={LEFT - 10}
              y={y(tick)}
              dy="0.32em"
              textAnchor="end"
              className="fill-fg-subtle font-mono text-[11px] tabular-nums"
            >
              {formatTick(tick)}
            </text>
          </g>
        ))}

        {xTicks.map((tick, index) => (
          <text
            key={tick}
            x={LEFT + (plotWidth * index) / Math.max(xTicks.length - 1, 1)}
            y={height - 6}
            textAnchor={index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"}
            className="fill-fg-subtle font-mono text-[11px] tabular-nums"
          >
            {tick}
          </text>
        ))}

        {references.map((reference) => (
          <g key={reference.label}>
            <line
              x1={LEFT}
              x2={width - RIGHT}
              y1={y(reference.value)}
              y2={y(reference.value)}
              stroke="var(--color-fg-subtle)"
              strokeOpacity="0.55"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <text
              x={width - RIGHT}
              y={y(reference.value) - 5}
              textAnchor="end"
              className="fill-fg-subtle text-[11px] tabular-nums"
            >
              {reference.label}
            </text>
          </g>
        ))}

        <g>
          <path d={area} fill={`url(#${gradient})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {hover !== null && (
            <line
              x1={activeX}
              x2={activeX}
              y1={TOP}
              y2={bottom}
              stroke="var(--color-line-strong)"
              strokeWidth="1"
            />
          )}
          <circle
            cx={activeX}
            cy={activeY}
            r="4"
            fill="currentColor"
            stroke="var(--color-surface)"
            strokeWidth="2"
          />
        </g>

        {/* Hit areas wider than the marks, one per point. */}
        {points.map(([px], index) => (
          <rect
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            x={px - step / 2}
            y={TOP}
            width={step}
            height={plotHeight}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
          />
        ))}
      </svg>
      {hover !== null && (
        <span
          role="tooltip"
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-overlay"
          style={{ left: activeX, top: activeY - 12 }}
        >
          <span className="block text-fg-muted">{labels[hover]}</span>
          <span className="font-semibold text-fg tabular-nums">
            {formatValue(values[hover] ?? 0)}
          </span>
        </span>
      )}
    </div>
  );
}
