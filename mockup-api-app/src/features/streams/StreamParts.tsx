import { useTranslation } from "react-i18next";

import { IconPause, IconPlay } from "@/components/icons";
import { LiveBars } from "@/components/ui/LiveBars";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import { useSetStreamStatus, type StreamSummary } from "./api";
import { minutesOf, NUMBER, rateOf } from "./stream-format";
import { usePlayback } from "./use-playback";

/** The channel clients connect through, as a small mono chip. */
export function ChannelChip({ stream }: { stream: StreamSummary }) {
  const { t } = useTranslation();
  return (
    <span className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold text-fg">
      {t(`streams.channel.${stream.channel}`)}
    </span>
  );
}

/**
 * A tiny bar chart of recent values, such as events a second: the newest on the right, gray
 * while nothing moves.
 */
export function MiniBars({
  values,
  live = true,
  className,
}: {
  values: readonly number[];
  live?: boolean;
  className?: string;
}) {
  const max = Math.max(...values, 1e-9);
  return (
    <span aria-hidden className={cn("inline-flex h-3.5 items-end gap-[2px]", className)}>
      {values.map((value, index) => (
        <span
          // Bars are positions in time: the same index is the same moment.
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          style={{ height: `${Math.max(12, (value / max) * 100)}%` }}
          className={cn(
            "w-[3px] rounded-full transition-[height] duration-500",
            live ? "bg-brand/70" : "bg-fg-subtle/60",
          )}
        />
      ))}
    </span>
  );
}

const RING = 2 * Math.PI * 6;

/**
 * Where a replay goes, for a stream's footer: a small ring that fills as the pass goes and the
 * time into it against the whole, with the event it is on in a tooltip.
 */
export function PlaybackStatus({
  stream,
  playback,
}: {
  stream: StreamSummary;
  playback: NonNullable<StreamSummary["playback"]>;
}) {
  const { t } = useTranslation();
  const { running, finished, pass, events, seconds, share, event } = usePlayback(stream, playback);
  return (
    <span
      className="inline-flex items-center gap-2"
      title={t("streams.playback.event", {
        value: NUMBER.format(event),
        total: NUMBER.format(events),
      })}
    >
      <svg aria-hidden viewBox="0 0 16 16" className="size-4 -rotate-90">
        <circle cx="8" cy="8" r="6" fill="none" stroke="var(--color-line)" strokeWidth="2" />
        <circle
          cx="8"
          cy="8"
          r="6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={RING}
          strokeDashoffset={RING * (1 - share)}
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-linear",
            running ? "text-brand" : "text-fg-subtle",
          )}
        />
      </svg>
      {finished ? (
        t("streams.playback.ended")
      ) : (
        <span className="font-mono text-xs">
          <span className="text-fg">{minutesOf(seconds)}</span> / {minutesOf(playback.passSeconds)}
          {pass > 1 && (
            <span className="ml-2 font-sans text-sm">
              {t("streams.playback.pass", { value: pass })}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/** Moving bars and the rate while it runs; still gray bars and "Pausado" otherwise. */
export function StatusLabel({ stream }: { stream: StreamSummary }) {
  const { t } = useTranslation();
  if (stream.status !== "RUNNING") {
    return (
      <span className="inline-flex items-center gap-2">
        <LiveBars live={false} />
        {t("streams.paused")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <LiveBars />
      {rateOf(stream.totalPerMinute, t)}
    </span>
  );
}

/** Pauses a running stream or resumes a paused one; the list updates at once. */
export function PauseButton({
  stream,
  projectId,
  className,
  withLabel = false,
}: {
  stream: StreamSummary;
  projectId: string;
  className?: string;
  /** Shows "Pausar" or "Reanudar" next to the icon. */
  withLabel?: boolean;
}) {
  const { t } = useTranslation();
  const setStatus = useSetStreamStatus(projectId);
  const running = stream.status === "RUNNING";
  const label = t(running ? "streams.pause" : "streams.resume", { name: stream.name });
  return (
    <button
      type="button"
      onClick={() =>
        setStatus.mutate(
          { id: stream.id, status: running ? "PAUSED" : "RUNNING" },
          {
            onSuccess: () =>
              running
                ? toast.info(
                    t("streams.pausedToast", { name: stream.name }),
                    t("streams.pausedToastDetail"),
                  )
                : toast.success(
                    t("streams.resumedToast", { name: stream.name }),
                    t("streams.resumedToastDetail"),
                  ),
            onError: () => toast.error(t("streams.statusError")),
          },
        )
      }
      aria-label={withLabel ? undefined : label}
      title={withLabel ? undefined : label}
      className={cn(
        "shrink-0 rounded-xl border border-line text-fg-muted transition-colors hover:border-line-strong hover:bg-subtle hover:text-fg",
        withLabel
          ? "inline-flex h-10 items-center gap-2 px-4 text-sm font-medium text-fg"
          : "grid size-10 place-items-center",
        className,
      )}
    >
      {running ? (
        <IconPause className="size-[18px]" aria-hidden />
      ) : (
        <IconPlay className="size-[18px]" aria-hidden />
      )}
      {withLabel && (
        <span className="max-sm:sr-only">
          {t(running ? "streams.detail.pause" : "streams.detail.resume")}
        </span>
      )}
    </button>
  );
}
