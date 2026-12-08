import { useTranslation } from "react-i18next";

import { IconPause, IconPlay } from "@/components/icons";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import { useSetStreamStatus, type StreamSummary } from "./api";
import { rateOf } from "./stream-format";

/** The channel clients connect through, as a small mono chip. */
export function ChannelChip({ stream }: { stream: StreamSummary }) {
  const { t } = useTranslation();
  return (
    <span className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-[10px] font-semibold text-fg">
      {t(`streams.channel.${stream.channel}`)}
    </span>
  );
}

/** A pulsing green dot and the rate while it runs; a gray dot and "Pausado" otherwise. */
export function StatusLabel({ stream }: { stream: StreamSummary }) {
  const { t } = useTranslation();
  if (stream.status !== "RUNNING") {
    return (
      <span className="inline-flex items-center gap-2">
        <span aria-hidden className="size-2 rounded-full bg-fg-subtle" />
        {t("streams.paused")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="relative flex size-2">
        <span className="absolute inset-0 animate-ping rounded-full bg-success/60 motion-reduce:hidden" />
        <span className="relative size-2 rounded-full bg-success" />
      </span>
      {rateOf(stream.eventsPerMinute, t)}
    </span>
  );
}

/** Pauses a running stream or resumes a paused one; the list updates at once. */
export function PauseButton({
  stream,
  projectId,
  className,
}: {
  stream: StreamSummary;
  projectId: string;
  className?: string;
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
          { onError: () => toast.error(t("streams.statusError")) },
        )
      }
      aria-label={label}
      title={label}
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:border-line-strong hover:bg-subtle hover:text-fg",
        className,
      )}
    >
      {running ? (
        <IconPause className="size-[18px]" aria-hidden />
      ) : (
        <IconPlay className="size-[18px]" aria-hidden />
      )}
    </button>
  );
}
