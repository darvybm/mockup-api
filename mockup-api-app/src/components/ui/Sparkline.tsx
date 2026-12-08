import { useId, useState } from "react";

import { cn } from "@/lib/cn";

/**
 * A small trend line, one series: a 2px line with a faint area under it and a dot on the last
 * value. Hovering shows a guide and a tooltip with that point's label and value.
 */
export function Sparkline({
  values,
  labels,
  formatValue = String,
  label,
  width = 96,
  height = 28,
  scale = "zero",
  muted = false,
  className,
}: {
  values: number[];
  /** One per value, shown in the tooltip (such as the day). */
  labels: string[];
  formatValue?: (value: number) => string;
  /** Accessible summary of the whole line. */
  label: string;
  width?: number;
  height?: number;
  /** "zero" starts the axis at 0; "range" fits it to the values, for series far from zero. */
  scale?: "zero" | "range";
  /** Gray instead of the brand color, such as for something paused. */
  muted?: boolean;
  className?: string;
}) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  if (values.length < 2) return null;

  const pad = 3;
  const max = scale === "range" ? Math.max(...values) : Math.max(...values, 1);
  const min = scale === "range" ? Math.min(...values) : 0;
  const span = max - min || 1;
  const step = (width - pad * 2) / (values.length - 1);
  const points = values.map((value, index): [number, number] => [
    pad + index * step,
    height - pad - ((value - min) / span) * (height - pad * 2),
  ]);
  const line = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${points.at(-1)![0].toFixed(1)},${height} L${pad},${height} Z`;
  const active = hover ?? values.length - 1;
  const [activeX, activeY] = points[active]!;

  return (
    <span
      className={cn("relative inline-flex shrink-0", className)}
      onMouseLeave={() => setHover(null)}
    >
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
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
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
            y1={0}
            y2={height}
            stroke="var(--color-line-strong)"
            strokeWidth="1"
          />
        )}
        <circle
          cx={activeX}
          cy={activeY}
          r="3"
          fill="currentColor"
          stroke="var(--color-surface)"
          strokeWidth="2"
        />
        {/* Hit areas wider than the marks, one per point. */}
        {points.map(([x], index) => (
          <rect
            key={x}
            x={x - step / 2}
            y={0}
            width={step}
            height={height}
            fill="transparent"
            onMouseEnter={() => setHover(index)}
          />
        ))}
      </svg>
      {hover !== null && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full z-20 mb-2 -translate-x-1/2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-overlay"
          style={{ left: activeX }}
        >
          <span className="block text-fg-muted">{labels[hover]}</span>
          <span className="font-semibold text-fg tabular-nums">
            {formatValue(values[hover] ?? 0)}
          </span>
        </span>
      )}
    </span>
  );
}
