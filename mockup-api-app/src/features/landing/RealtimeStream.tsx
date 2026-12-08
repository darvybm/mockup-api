import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LiveBars } from "@/components/ui/LiveBars";

import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";
import { useTicker } from "@/lib/use-ticker";

import { BlockHeading } from "./BlockHeading";

const STEP_MS = 450;
const WINDOW = 48;
const CHART_WIDTH = 480;
const CHART_HEIGHT = 140;
const MIN_TEMP = 17;
const MAX_TEMP = 30;

/**
 * Simulated temperature reading number `index`: a slow trend, a faster ripple and a spike every
 * so often. Deterministic, so the chart is the same on every visit.
 */
function reading(index: number): number {
  const trend = 22.5 + 2.2 * Math.sin(index / 9);
  const ripple = 0.7 * Math.sin(index * 1.7) + 0.4 * Math.sin(index * 3.1);
  const spike = index % 29 === 17 ? 4.2 : 0;
  return Math.round((trend + ripple + spike) * 10) / 10;
}

const isSpike = (index: number) => index % 29 === 17;

function toPoint(value: number, position: number): [number, number] {
  const x = (position / (WINDOW - 1)) * CHART_WIDTH;
  const y = CHART_HEIGHT - ((value - MIN_TEMP) / (MAX_TEMP - MIN_TEMP)) * CHART_HEIGHT;
  return [x, y];
}

/** "12:04:31.5": wall-clock-like timestamp of reading `index`. */
function timestamp(index: number): string {
  const tenths = 44_710 * 10 + index * (STEP_MS / 100);
  const seconds = Math.floor(tenths / 10);
  const hh = String(Math.floor(seconds / 3600) % 24).padStart(2, "0");
  const mm = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}.${Math.floor(tenths % 10)}`;
}

const CHANNELS = ["SSE", "WebSocket", "Webhook"] as const;

/**
 * A live sensor stream set straight on the band: the current reading in large type, a chart
 * whose past fades out to the left, and the latest events as terminal lines fading upwards.
 */
function StreamVisual() {
  const { t } = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>(0.3);
  const [step, setStep] = useState(WINDOW);
  useTicker(inView, STEP_MS, () => setStep((current) => current + 1));

  const indexes = Array.from({ length: WINDOW }, (_, position) => step - WINDOW + position);
  const points = indexes.map((index, position) => toPoint(reading(index), position));
  const line = points.map(([x, y], position) => `${position === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const area = `${line} L${CHART_WIDTH},${CHART_HEIGHT} L0,${CHART_HEIGHT} Z`;
  const last = points.at(-1) ?? [0, 0];
  const spikes = indexes
    .map((index, position) => ({ index, point: points[position] }))
    .filter(({ index }) => isSpike(index));
  const activeChannel = Math.floor(step / 8) % CHANNELS.length;
  const current = reading(step - 1);
  const rising = current >= reading(step - 2);
  const events = indexes.slice(-5);

  return (
    <div ref={ref} aria-hidden className="relative font-mono">
      <div className="pointer-events-none absolute -inset-x-8 -inset-y-12 bg-[radial-gradient(rgb(255_255_255/0.14)_1.2px,transparent_1.2px)] mask-[radial-gradient(ellipse_at_center,#000_25%,transparent_72%)] bg-size-[18px_18px]" />

      <div className="relative flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <span className="text-fg-muted">sensors/temperature</span>
        {CHANNELS.map((channel, index) => (
          <span
            key={channel}
            className={cn(
              "relative pb-1.5 transition-colors duration-300",
              index === activeChannel ? "text-fg" : "text-fg-subtle",
            )}
          >
            {channel}
            <span
              className={cn(
                "absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand transition-transform duration-500",
                index === activeChannel ? "scale-x-100" : "scale-x-0",
              )}
            />
          </span>
        ))}
        <span className="ml-auto flex items-center gap-1.5 text-success">
          <LiveBars className="h-2.5" />
          {t("landing.realtime.eventsPerSecond", { count: 8 })}
        </span>
      </div>

      <div className="relative mt-6 flex items-baseline gap-3">
        <span className="font-sans text-5xl font-semibold tracking-tight text-fg tabular-nums">
          {current.toFixed(1)}
        </span>
        <span className="text-sm text-fg-subtle">°C</span>
        <span className={cn("text-sm", rising ? "text-danger" : "text-success")}>
          {rising ? "▲" : "▼"}
        </span>
      </div>

      {/* The past fades out to the left; the newest reading sits on the right edge. */}
      <div className="relative mt-4 h-44 mask-[linear-gradient(to_right,transparent,#000_22%)]">
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id="stream-fill" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.16" />
              <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#stream-fill)" />
          <path
            d={line}
            fill="none"
            stroke="var(--color-brand)"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {/* Dots are HTML so they stay round while the chart stretches to its width. */}
        {spikes.map(({ index, point }) =>
          point ? (
            <span
              key={index}
              className="absolute size-2 -translate-1/2 rounded-full bg-danger"
              style={{
                left: `${(point[0] / CHART_WIDTH) * 100}%`,
                top: `${(point[1] / CHART_HEIGHT) * 100}%`,
              }}
            />
          ) : null,
        )}
        <span
          className="absolute size-2 -translate-1/2 rounded-full bg-brand transition-[top] duration-300"
          style={{ left: "100%", top: `${(last[1] / CHART_HEIGHT) * 100}%` }}
        />
      </div>

      {/* Latest events, newest at the bottom; older lines fade upwards. */}
      <div className="relative mt-6 flex flex-col gap-1 mask-[linear-gradient(transparent,#000_45%)] text-[12px]">
        {events.map((index) => (
          <div key={index} className="flex animate-row-in items-center gap-3 whitespace-nowrap">
            <span className="text-brand-text">›</span>
            <span className="text-fg-subtle">{timestamp(index)}</span>
            <span className="truncate">
              <span className="text-fg-subtle">sensorId </span>
              <span className="text-fg-muted">th-07</span>
              <span className="text-fg-subtle"> temp </span>
              <span className={isSpike(index) ? "text-danger" : "text-fg"}>
                {reading(index).toFixed(1)}
              </span>
              <span className="text-fg-subtle"> hum </span>
              <span className="text-fg">{40 + (index % 7)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Highlighted block for real-time streams (sensors, telemetry) to test data pipelines. */
export function RealtimeStream() {
  const { t } = useTranslation();

  return (
    <div
      id="streaming"
      className="grid scroll-mt-28 items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14"
    >
      {/* Mirrored layout: the demo leads on wide screens, the text follows. */}
      <div className="order-2 lg:order-1">
        <StreamVisual />
      </div>
      <div className="order-1 lg:order-2">
        <BlockHeading
          label={t("landing.realtime.label")}
          title={t("landing.realtime.title")}
          highlight={t("landing.realtime.titleHighlight")}
          description={t("landing.realtime.description")}
          points={(["channels", "rate", "series"] as const).map((key) => ({
            title: t(`landing.realtime.points.${key}Title`),
            text: t(`landing.realtime.points.${key}`),
          }))}
          inDevelopment
          action={{ label: t("landing.realtime.action"), to: "/app" }}
        />
      </div>
    </div>
  );
}
