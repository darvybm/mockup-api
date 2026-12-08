import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { FilterPills } from "@/components/ui/FilterPills";
import { LineChart } from "@/components/ui/LineChart";
import { Select } from "@/components/ui/Select";

import type { StreamDetail } from "./api";
import { EventFeed } from "./EventFeed";
import { agoLabels, NUMBER } from "./stream-format";
import { ratesAround, tickOf, useLiveSeries, useNow, useWidth } from "./stream-live";
import { MiniBars } from "./StreamParts";

const ALL = "__all__";
/** Up to this many entities are pills; more go in a list. */
const MAX_PILLS = 6;
const RATE_BARS = 16;
const CHART_HEIGHT = 320;

/** The names of a stream's entities, from its entity field: "hum-01" to "hum-20". */
function entitiesOf(stream: StreamDetail): string[] {
  if (stream.source !== "FIELDS" || stream.entityCount < 2) return [];
  const field = stream.fields.find((candidate) => candidate.generator === "stream.entity");
  if (!field) return [];
  const prefix = String(field.args[0] ?? "item-");
  return Array.from(
    { length: stream.entityCount },
    (_, index) => `${prefix}${String(index + 1).padStart(2, "0")}`,
  );
}

/**
 * One entity's recent values, made from the whole stream's: counts split among entities, and
 * measures moved up or down a little and with noise of their own, the same each time.
 */
function seriesOf(recent: readonly number[], entity: number, entityCount: number, count: boolean) {
  if (count) return recent.map((value) => Math.round(value / entityCount));
  const mean = recent.reduce((sum, value) => sum + value, 0) / Math.max(recent.length, 1);
  const spread = Math.max(...recent) - Math.min(...recent) || 1;
  const offset = (((entity * 7919) % 100) / 100 - 0.5) * spread * 0.8;
  return recent.map((value, index) => {
    const noise = ((((entity + 3) * (index + 7) * 104_729) % 1000) / 1000 - 0.5) * spread * 0.3;
    return Math.round((value + (value - mean) * 0.2 + offset + noise) * 100) / 100;
  });
}

/** A figure on top of the tab: its name, its value large, and a line under it. */
function Metric({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: string;
  unit?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-2xl bg-surface px-5 py-4 shadow-card">
      <span className="truncate text-xs text-fg-subtle">{label}</span>
      <span className="flex items-baseline gap-1.5">
        <span className="text-[26px] leading-none font-semibold tracking-tight tabular-nums">
          {value}
        </span>
        {unit && <span className="text-sm text-fg-subtle">{unit}</span>}
      </span>
      <span className="flex min-h-4 items-center gap-2 text-xs text-fg-muted">{children}</span>
    </div>
  );
}

/** Events a second right now, moving around the stream's base rate, with its recent bars. */
function RateMetric({ stream }: { stream: StreamDetail }) {
  const { t } = useTranslation();
  const running = stream.status === "RUNNING";
  const perMinute = useLiveSeries(
    ratesAround(stream.totalPerMinute, RATE_BARS),
    running,
    // A new bar a second, whatever the rate.
    60,
  );
  const current = running ? (perMinute.at(-1) ?? 0) : 0;
  const perSecond = stream.totalPerMinute >= 60;
  return (
    <Metric
      label={t("streams.liveTab.rate")}
      value={NUMBER.format(perSecond ? Math.round(current / 6) / 10 : Math.round(current))}
      unit={perSecond ? t("streams.create.perSecond") : t("streams.create.perMinute")}
    >
      <MiniBars values={perMinute} live={running} />
      {t(`streams.rhythm.modes.${stream.rhythm.mode}.label`)}
    </Metric>
  );
}

/** Events sent since midnight, counted up while the stream runs. */
function TodayMetric({ stream }: { stream: StreamDetail }) {
  const { t } = useTranslation();
  const running = stream.status === "RUNNING";
  const [since] = useState(() => Date.now());
  const now = useNow(1000, running);
  const today = Math.round(
    stream.eventsToday + (stream.totalPerMinute / 60) * Math.max(0, (now - since) / 1000),
  );
  return (
    <Metric label={t("streams.liveTab.today")} value={NUMBER.format(today)}>
      {t("streams.liveTab.perHour", {
        value: NUMBER.format(Math.round(stream.totalPerMinute * 60)),
      })}
    </Metric>
  );
}

/**
 * A stream as it runs: its figures on top, then the chart of its charted field (or the events an
 * interval) for all its entities or one, with the minimum and maximum drawn in, and the events
 * as they leave on the side.
 */
export function LiveTab({
  stream,
  onShowClients,
}: {
  stream: StreamDetail;
  onShowClients: () => void;
}) {
  const { t } = useTranslation();
  const [entity, setEntity] = useState(ALL);
  const entities = entitiesOf(stream);
  const running = stream.status === "RUNNING";
  const count = stream.chartField === null;
  const index = entities.indexOf(entity);
  const values = useLiveSeries(
    index < 0 ? stream.recent : seriesOf(stream.recent, index, entities.length, count),
    running,
    stream.totalPerMinute,
    `${entity}-${stream.chartField}-${stream.updatedAt}`,
  );
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>();
  const field = stream.chartField ?? t("streams.events");
  const current = values.at(-1) ?? 0;
  const average = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.round(((values.length - 1) * tickOf(stream.totalPerMinute)) / 1000);
  const ago = (seconds: number) =>
    seconds < 60
      ? t("streams.ago.seconds", { count: seconds })
      : t("streams.ago.minutes", { count: Math.round(seconds / 60) });
  const unit = stream.unit ? ` ${stream.unit}` : "";
  const entityOptions = [
    { value: ALL, label: t("streams.liveTab.allEntities") },
    ...entities.map((name) => ({ value: name, label: name })),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label={count ? t("streams.liveTab.perInterval") : t("streams.liveTab.current", { field })}
          value={NUMBER.format(current)}
          unit={stream.unit}
        >
          {t("streams.liveTab.average", { value: NUMBER.format(Math.round(average * 100) / 100) })}
        </Metric>
        <RateMetric stream={stream} />
        <TodayMetric stream={stream} />
        <Metric label={t("streams.liveTab.clients")} value={NUMBER.format(stream.clients)}>
          <button
            type="button"
            onClick={onShowClients}
            className="font-medium text-brand-text hover:underline"
          >
            {t("streams.liveTab.seeClients")}
          </button>
        </Metric>
      </div>

      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="flex min-w-0 flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
            <span className="flex items-baseline gap-2">
              <span className="font-mono text-sm font-medium">{field}</span>
              {stream.unit && <span className="text-xs text-fg-subtle">{stream.unit}</span>}
            </span>
            {entities.length > 0 &&
              (entities.length <= MAX_PILLS ? (
                <FilterPills
                  legend={t("streams.liveTab.entity")}
                  name="live-entity"
                  value={entity}
                  onChange={setEntity}
                  size="sm"
                  options={entityOptions}
                />
              ) : (
                <Select
                  value={entity}
                  onValueChange={setEntity}
                  aria-label={t("streams.liveTab.entity")}
                  options={entityOptions}
                  className="w-52"
                />
              ))}
          </div>
          <div ref={chartRef} style={{ height: CHART_HEIGHT }}>
            {chartWidth > 0 && (
              <LineChart
                values={values}
                labels={agoLabels(values.length, stream, t)}
                formatValue={(value) => `${NUMBER.format(value)}${unit}`}
                formatTick={(value) => NUMBER.format(value)}
                label={t("streams.chart", { field })}
                width={chartWidth}
                height={CHART_HEIGHT}
                scale={count ? "zero" : "range"}
                xTicks={[ago(span), ago(Math.round(span / 2)), t("streams.ago.now")]}
                references={
                  max > min
                    ? [
                        {
                          value: max,
                          label: t("streams.liveTab.max", { value: NUMBER.format(max) }),
                        },
                        {
                          value: min,
                          label: t("streams.liveTab.min", { value: NUMBER.format(min) }),
                        },
                      ]
                    : []
                }
                muted={!running}
              />
            )}
          </div>
        </section>
        {/* The feed takes the chart's height, however many events it holds. */}
        <div className="relative h-[28rem] lg:h-auto">
          <EventFeed stream={stream} className="absolute inset-0 min-h-0" />
        </div>
      </div>
    </div>
  );
}
