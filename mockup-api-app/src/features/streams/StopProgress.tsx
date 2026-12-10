import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { IconRefresh, IconStop } from "@/components/icons";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { cn } from "@/lib/cn";

import { streamKeys, useStreamAction, type StreamDetail } from "./api";
import { minutesOf, NUMBER } from "./stream-format";
import { useRun } from "./use-run";

/**
 * How close a stream is to stopping on its own, as a light row under its address: what it has
 * sent or how long it has been sending, on a bar up to the stop, and a way to start again.
 */
export function StopProgress({
  projectId,
  stream,
  run,
}: {
  projectId: string;
  stream: StreamDetail;
  run: NonNullable<StreamDetail["run"]>;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const restart = useStreamAction(projectId, stream.id, "restart");
  const { running, finished, sent, seconds, share } = useRun(stream, run);
  const stop = stream.rhythm.stop;

  // Reached here first: the server has paused it by now, so the page asks for the new state.
  useEffect(() => {
    if (finished && !run.finished) {
      void queryClient.invalidateQueries({ queryKey: streamKeys.detail(projectId, stream.id) });
      void queryClient.invalidateQueries({ queryKey: streamKeys.list(projectId) });
    }
  }, [finished, run.finished, queryClient, projectId, stream.id]);

  if (!stop) return null;
  const events = stop.kind === "EVENTS";
  const limit = events ? NUMBER.format(stop.value) : minutesOf(stop.value * 60);
  const restartLabel = t("streams.stop.again");

  return (
    <section
      aria-label={t("streams.stop.progress")}
      className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-3 text-sm text-fg-muted tabular-nums"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <IconStop
          className={cn("size-4 shrink-0", running ? "text-brand" : "text-fg-subtle")}
          aria-hidden
        />
        <span className="truncate text-fg">
          {finished
            ? t(events ? "streams.stop.finishedEvents" : "streams.stop.finishedMinutes", {
                value: NUMBER.format(stop.value),
                count: stop.value,
              })
            : t(events ? "streams.stop.afterEvents" : "streams.stop.afterMinutes", {
                value: NUMBER.format(stop.value),
                count: stop.value,
              })}
        </span>
        {!running && !finished && <span>{t("streams.paused")}</span>}
      </span>
      <span className="flex min-w-40 flex-1 items-center gap-3 font-mono text-xs max-sm:order-last max-sm:basis-full">
        <span className="text-fg">{events ? NUMBER.format(sent) : minutesOf(seconds)}</span>
        <progress
          aria-label={t("streams.stop.progress")}
          max={1}
          value={share}
          className="h-1 flex-1 appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand"
        />
        <span className="text-fg-subtle">{limit}</span>
      </span>
      <Tooltip content={restartLabel}>
        <button
          type="button"
          aria-label={restartLabel}
          onClick={() =>
            restart.mutate(undefined, {
              onSuccess: () => toast.success(t("streams.stop.restarted")),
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
