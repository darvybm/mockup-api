import { useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/cn";

import type { RequestLogSummary } from "./api";
import { CLIENT_ERROR_FILL, SERVER_ERROR_FILL } from "./inspector-format";

/**
 * Status fills, validated for color vision deficiency on both surfaces (dataviz validator):
 * 4xx and 5xx stay apart by lightness, successful requests are a recessive neutral.
 */
const FILL = {
  ok: "bg-[light-dark(#c2c2c2,#474747)]",
  client: CLIENT_ERROR_FILL,
  server: SERVER_ERROR_FILL,
} as const;
type Series = keyof typeof FILL;
const SERIES: readonly Series[] = ["ok", "client", "server"];

/** Bucket widths, from 10 seconds to a day; the first that gives at most MAX_BUCKETS wins. */
const STEPS_MS = [10, 30, 60, 120, 300, 600, 900, 1800, 3600, 10_800, 21_600, 43_200, 86_400].map(
  (seconds) => seconds * 1000,
);
const MAX_BUCKETS = 48;

interface Bucket {
  start: number;
  counts: Record<Series, number>;
  total: number;
}

/** The counts of several buckets added up, per series. */
function sumCounts(span: readonly { counts: Record<Series, number> }[]) {
  const total: Record<Series, number> = { ok: 0, client: 0, server: 0 };
  for (const bucket of span) {
    for (const series of SERIES) total[series] += bucket.counts[series];
  }
  return total;
}

const seriesOf = (status: number): Series =>
  status >= 500 ? "server" : status >= 400 ? "client" : "ok";

function buckets(requests: RequestLogSummary[], from: number, to: number): Bucket[] {
  const step = STEPS_MS.find((ms) => (to - from) / ms <= MAX_BUCKETS) ?? STEPS_MS.at(-1)!;
  const start = Math.floor(from / step) * step;
  const count = Math.max(1, Math.ceil((to - start) / step));
  const result: Bucket[] = Array.from({ length: count }, (_, index) => ({
    start: start + index * step,
    counts: { ok: 0, client: 0, server: 0 },
    total: 0,
  }));
  for (const request of requests) {
    const index = Math.floor((Date.parse(request.handledAt) - start) / step);
    const bucket = result[index];
    if (!bucket) continue;
    bucket.counts[seriesOf(request.status)] += 1;
    bucket.total += 1;
  }
  return result;
}

/**
 * Requests over time as stacked columns by status family. Hovering a column shows its counts;
 * dragging across columns picks that span as the time filter.
 */
export function RequestTimeline({
  requests,
  from,
  to,
  onSelect,
}: {
  requests: RequestLogSummary[];
  /** The window shown, in epoch milliseconds. */
  from: number;
  to: number;
  /** A dragged span, in epoch milliseconds. */
  onSelect: (from: number, to: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ anchor: number; current: number } | null>(null);
  const data = buckets(requests, from, to);
  const step = data.length > 1 ? data[1]!.start - data[0]!.start : to - from;
  const max = Math.max(1, ...data.map((bucket) => bucket.total));
  const total = data.reduce((sum, bucket) => sum + bucket.total, 0);
  const sameDay = new Date(from).toDateString() === new Date(to).toDateString();
  const time = (ms: number) =>
    new Date(ms).toLocaleString(
      i18n.language,
      step < 60_000
        ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }
        : sameDay || step < 3_600_000
          ? { hour: "2-digit", minute: "2-digit", hour12: false }
          : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false },
    );
  // Indices come from an earlier render: the columns may have changed since, so they are clamped.
  const last = data.length - 1;
  const clamp = (index: number) => Math.min(last, Math.max(0, index));
  const selection: [number, number] | null = drag
    ? [clamp(Math.min(drag.anchor, drag.current)), clamp(Math.max(drag.anchor, drag.current))]
    : null;
  const hovered = hover === null || hover > last ? null : hover;
  // While dragging the tooltip sums the selected span; otherwise it shows the hovered column.
  const span: [number, number] | null = selection ?? (hovered === null ? null : [hovered, hovered]);
  const tip = span && {
    from: data[span[0]]!.start,
    to: data[span[1]]!.start + step,
    center: (span[0] + span[1] + 1) / 2 / data.length,
    counts: sumCounts(data.slice(span[0], span[1] + 1)),
  };
  const ticks = [0, Math.floor(data.length / 3), Math.floor((2 * data.length) / 3)];

  const indexAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
    return Math.min(data.length - 1, Math.max(0, Math.floor(ratio * data.length)));
  };

  const finish = () => {
    if (selection) {
      const [first, end] = selection;
      onSelect(data[first]!.start, data[end]!.start + step);
    }
    setDrag(null);
  };

  return (
    <section
      aria-label={t("inspector.timeline.label", { count: total })}
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between gap-3 text-xs">
        <span className="text-fg-muted">
          <span className="font-medium text-fg tabular-nums">{total}</span>{" "}
          {t("inspector.timeline.requests", { count: total })}
        </span>
        <span className="flex items-center gap-3 text-fg-muted">
          {SERIES.map((series) => (
            <span key={series} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={cn("h-0.5 w-3 rounded-full", FILL[series])} />
              {t(`inspector.timeline.series.${series}`)}
            </span>
          ))}
        </span>
      </div>

      <div
        role="presentation"
        className="relative flex h-16 cursor-crosshair touch-none items-end select-none"
        onPointerMove={(event) => {
          const index = indexAt(event);
          setHover(index);
          if (drag) setDrag({ ...drag, current: index });
        }}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          const index = indexAt(event);
          setDrag({ anchor: index, current: index });
        }}
        onPointerUp={finish}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => setHover(null)}
      >
        {data.map((bucket, index) => {
          const selected = selection && index >= selection[0] && index <= selection[1];
          return (
            <div
              key={bucket.start}
              className={cn(
                "flex h-full flex-1 items-end justify-center rounded-sm px-px",
                selected && "bg-brand/15",
                hovered === index && !selection && "bg-subtle",
              )}
            >
              <div
                className="flex w-full max-w-6 flex-col-reverse gap-0.5"
                style={{ height: `${(bucket.total / max) * 100}%` }}
              >
                {SERIES.filter((series) => bucket.counts[series] > 0).map(
                  (series, position, list) => (
                    <div
                      key={series}
                      className={cn(FILL[series], position === list.length - 1 && "rounded-t")}
                      style={{ flexGrow: bucket.counts[series], minHeight: 2 }}
                    />
                  ),
                )}
              </div>
            </div>
          );
        })}
        {tip && (
          <div
            role="tooltip"
            className="pointer-events-none absolute bottom-[calc(100%+8px)] z-20 flex min-w-36 flex-col gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-overlay"
            style={{
              left: `${tip.center * 100}%`,
              // Slides from left-aligned to right-aligned across the chart, so it never overflows.
              transform: `translateX(-${tip.center * 100}%)`,
            }}
          >
            <span className="font-medium text-fg tabular-nums">
              {time(tip.from)} – {time(tip.to)}
            </span>
            {SERIES.some((series) => tip.counts[series] > 0) ? (
              SERIES.filter((series) => tip.counts[series] > 0).map((series) => (
                <span key={series} className="flex items-center gap-2 text-fg-muted">
                  <span aria-hidden className={cn("size-2 rounded-sm", FILL[series])} />
                  {t(`inspector.timeline.series.${series}`)}
                  <span className="ml-auto pl-4 font-medium text-fg tabular-nums">
                    {tip.counts[series]}
                  </span>
                </span>
              ))
            ) : (
              <span className="text-fg-muted">{t("inspector.timeline.none")}</span>
            )}
          </div>
        )}
      </div>

      <div className="relative h-4 text-[11px] text-fg-subtle tabular-nums">
        {ticks.map((index) =>
          data[index] ? (
            <span
              key={index}
              className="absolute"
              style={{ left: `${(index / data.length) * 100}%` }}
            >
              {time(data[index].start)}
            </span>
          ) : null,
        )}
        <span className="absolute right-0">{time(to)}</span>
      </div>
    </section>
  );
}
