import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { NavResources, NavStreams } from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Sparkline } from "@/components/ui/Sparkline";
import { cn } from "@/lib/cn";

import type { StreamSummary } from "./api";
import { agoLabels, NUMBER } from "./stream-format";
import { useLiveSeries, useWidth } from "./stream-live";
import { ChannelChip, PauseButton, StatusLabel } from "./StreamParts";

/**
 * A stream as a monitor tile: the latest value in large type, a chart across the whole width and
 * its rhythm, entities and clients underneath.
 */
export function StreamTile({
  stream,
  projectId,
  resource,
}: {
  stream: StreamSummary;
  projectId: string;
  /** The resource it reads, if any. */
  resource: { id: string; name: string } | undefined;
}) {
  const { t } = useTranslation();
  const running = stream.status === "RUNNING";
  const values = useLiveSeries(stream.recent, running, stream.eventsPerMinute);
  const [chartRef, chartWidth] = useWidth<HTMLDivElement>();
  const Icon = isIconKey(stream.icon) ? ICONS[stream.icon] : NavStreams;
  const field = stream.chartField ?? t("streams.events");
  const current = values.at(-1) ?? 0;

  return (
    <div className="flex h-full flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate text-[15px] font-semibold text-fg">{stream.name}</span>
          <span className="flex items-center gap-2">
            <span className="truncate font-mono text-sm text-fg-muted">{stream.path}</span>
            <ChannelChip stream={stream} />
          </span>
        </span>
        <PauseButton stream={stream} projectId={projectId} className="size-9" />
      </div>

      <div className="flex flex-col gap-1">
        <span className="flex items-baseline gap-2">
          <span
            className={cn(
              "text-[32px] leading-none font-semibold tracking-tight tabular-nums",
              running ? "text-fg" : "text-fg-subtle",
            )}
          >
            {NUMBER.format(current)}
          </span>
          {stream.unit && <span className="text-sm text-fg-subtle">{stream.unit}</span>}
        </span>
        <span className="font-mono text-xs text-fg-subtle">{field}</span>
      </div>

      <div ref={chartRef} className="h-14">
        {chartWidth > 0 && (
          <Sparkline
            values={values}
            labels={agoLabels(values.length, stream, t)}
            formatValue={(value) => NUMBER.format(value)}
            label={t("streams.chart", { field })}
            width={chartWidth}
            height={56}
            scale={stream.chartField ? "range" : "zero"}
            muted={!running}
          />
        )}
      </div>

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm text-fg-muted tabular-nums">
        <StatusLabel stream={stream} />
        {stream.entityCount > 1 && (
          <span>{t("streams.entities", { count: stream.entityCount })}</span>
        )}
        {resource && (
          <Link
            to={`/app/projects/${projectId}/resources/${resource.id}`}
            className="inline-flex items-center gap-1.5 hover:text-fg"
          >
            <NavResources className="size-4 text-fg-subtle" aria-hidden />
            {t("streams.fromResource", { name: resource.name })}
          </Link>
        )}
        <span>{t("streams.clients", { count: stream.clients })}</span>
      </div>
    </div>
  );
}
