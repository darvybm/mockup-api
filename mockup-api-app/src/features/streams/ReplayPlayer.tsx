import { useTranslation } from "react-i18next";

import { IconRefresh, IconReplay } from "@/components/icons";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";

import { useStreamAction, type StreamDetail } from "./api";
import { minutesOf, NUMBER } from "./stream-format";
import { usePlayback } from "./use-playback";

/**
 * What a replaying stream plays, as a light row under its address: the file, the event it is
 * on, the time into the pass on a wide bar, and a way to start from the first event again.
 */
export function ReplayPlayer({
  projectId,
  stream,
  playback,
}: {
  projectId: string;
  stream: StreamDetail;
  playback: NonNullable<StreamDetail["playback"]>;
}) {
  const { t } = useTranslation();
  const restart = useStreamAction(projectId, stream.id, "restart");
  const { running, finished, pass, events, seconds, share, event } = usePlayback(stream, playback);
  const replay = stream.replay;
  if (!replay) return null;
  const name =
    replay.from === "RECORDING"
      ? t("streams.replay.recordingName", { name: replay.name })
      : replay.name;
  const restartLabel = finished ? t("streams.playback.again") : t("streams.playback.fromStart");

  return (
    <section
      aria-label={t("streams.playback.progress")}
      className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-3 text-sm text-fg-muted tabular-nums"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <IconReplay
          className={cn("size-4 shrink-0", running ? "text-brand" : "text-fg-subtle")}
          aria-hidden
        />
        <span className="truncate text-fg" title={name}>
          {name}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-3">
        {finished ? (
          t("streams.playback.ended")
        ) : (
          <>
            <span>
              {t("streams.playback.event", {
                value: NUMBER.format(event),
                total: NUMBER.format(events),
              })}
            </span>
            {pass > 1 && <span>{t("streams.playback.pass", { value: pass })}</span>}
            {!running && <span>{t("streams.paused")}</span>}
          </>
        )}
      </span>
      <span className="flex min-w-40 flex-1 items-center gap-3 font-mono text-xs max-sm:order-last max-sm:basis-full">
        <span className="text-fg">{minutesOf(seconds)}</span>
        <progress
          aria-label={t("streams.playback.progress")}
          max={1}
          value={share}
          className="h-1 flex-1 appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand"
        />
        <span className="text-fg-subtle">{minutesOf(playback.passSeconds)}</span>
      </span>
      <Tooltip content={restartLabel}>
        <button
          type="button"
          aria-label={restartLabel}
          onClick={() =>
            restart.mutate(undefined, {
              onSuccess: () => toast.success(t("streams.control.restarted")),
              onError: () => toast.error(t("streams.control.restartFailed")),
            })
          }
          disabled={restart.isPending}
          className="grid size-7 shrink-0 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
        >
          <IconRefresh className="size-4" aria-hidden />
        </button>
      </Tooltip>
    </section>
  );
}
