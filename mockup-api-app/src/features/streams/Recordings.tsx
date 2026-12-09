import { Popover } from "radix-ui";
import { useTranslation } from "react-i18next";

import { IconChevronDown, IconDelete, IconDownload } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import {
  downloadRecording,
  RECORDING_MAX_EVENTS,
  RECORDING_MAX_SECONDS,
  RECORDINGS_KEPT,
  useRecordingActions,
  useStreamRecordings,
  type StreamDetail,
  type StreamRecording,
} from "./api";
import { lasted } from "./client-agent";
import { NUMBER } from "./stream-format";
import { useNow } from "./stream-live";

/** When a recording started: "8 dic, 14:03:27". */
export const STARTED = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/** "3:07": minutes and seconds. */
const minutesOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Two digits: 7 reads as "07". */
const two = (value: number) => String(value).padStart(2, "0");

/** "repartidores-20261208-140327.ndjson" */
function fileName(stream: StreamDetail, recording: StreamRecording) {
  const slug = stream.path.replace(/^\//, "").replaceAll("/", "-") || "stream";
  const at = new Date(recording.startedAt);
  const stamp = `${at.getFullYear()}${two(at.getMonth() + 1)}${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}`;
  return `${slug}-${stamp}.ndjson`;
}

function save(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** How long the recording running now has gone, against its limit. */
function useElapsed(recording: StreamRecording | undefined) {
  const now = useNow(1000, recording !== undefined);
  if (!recording) return 0;
  return Math.min(
    RECORDING_MAX_SECONDS,
    Math.max(0, (now - Date.parse(recording.startedAt)) / 1000),
  );
}

/** The finished recordings, to download or delete. */
function RecordingList({
  stream,
  projectId,
  done,
}: {
  stream: StreamDetail;
  projectId: string;
  done: StreamRecording[];
}) {
  const { t } = useTranslation();
  const { remove } = useRecordingActions(projectId, stream.id);
  const download = (recording: StreamRecording) =>
    downloadRecording(projectId, stream.id, recording.id).then(
      (text) => save(text, fileName(stream, recording)),
      () => toast.error(t("streams.recordings.downloadFailed")),
    );
  return (
    <ul className="flex flex-col divide-y divide-line">
      {done.map((recording) => {
        const seconds =
          (Date.parse(recording.endedAt ?? recording.startedAt) - Date.parse(recording.startedAt)) /
          1000;
        return (
          <li key={recording.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm text-fg tabular-nums">
                {STARTED.format(new Date(recording.startedAt))}
              </span>
              <span className="flex items-center gap-2 text-xs text-fg-muted tabular-nums">
                {lasted(seconds * 1000)}
                <span>
                  {t("streams.recordings.events", {
                    count: recording.events,
                    value: NUMBER.format(recording.events),
                  })}
                </span>
                {recording.stoppedBy === "LIMIT" && (
                  <Badge tone="warning">{t("streams.recordings.limit")}</Badge>
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void download(recording)}
              disabled={recording.events === 0}
              aria-label={t("streams.recordings.download")}
              title={t("streams.recordings.download")}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50"
            >
              <IconDownload className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() =>
                remove.mutate(recording.id, {
                  onSuccess: () => toast.success(t("streams.recordings.deleted")),
                })
              }
              aria-label={t("streams.recordings.delete")}
              title={t("streams.recordings.delete")}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
            >
              <IconDelete className="size-4" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Records what the stream sends, beside its pause button: one press starts, the next stops. While
 * it runs it shows the time against the limit; the finished ones open in a list to download as
 * NDJSON.
 */
export function RecordControl({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const recordings = useStreamRecordings(projectId, stream.id);
  const { start, stop } = useRecordingActions(projectId, stream.id);
  const list = recordings.data ?? [];
  const running = list.find((recording) => recording.status === "RECORDING");
  const done = list.filter((recording) => recording.status === "DONE");
  const paused = stream.status !== "RUNNING";
  const seconds = useElapsed(running);
  const share = running
    ? Math.max(seconds / RECORDING_MAX_SECONDS, running.events / RECORDING_MAX_EVENTS)
    : 0;

  const main = running ? (
    <button
      type="button"
      onClick={() => stop.mutate(running.id)}
      disabled={stop.isPending}
      title={t("streams.recordings.events", {
        count: running.events,
        value: NUMBER.format(running.events),
      })}
      className="relative inline-flex h-10 items-center gap-2 overflow-hidden px-4 text-sm font-medium text-danger transition-colors hover:bg-danger/10"
    >
      <span aria-hidden className="size-2.5 animate-pulse rounded-[2px] bg-danger" />
      {t("streams.recordings.stop")}
      <span className="font-mono text-xs tabular-nums">{minutesOf(seconds)}</span>
      <progress
        aria-label={t("streams.recordings.recording")}
        max={1}
        value={share}
        className="absolute inset-x-0 bottom-0 h-0.5 w-full appearance-none bg-transparent [&::-moz-progress-bar]:bg-danger [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-danger"
      />
    </button>
  ) : (
    <button
      type="button"
      onClick={() => start.mutate()}
      disabled={paused || start.isPending}
      title={paused ? t("streams.recordings.paused") : t("streams.recordings.help")}
      className="inline-flex h-10 items-center gap-2 px-4 text-sm font-medium text-fg transition-colors enabled:hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span aria-hidden className="size-2.5 rounded-full bg-danger" />
      {t("streams.recordings.record")}
    </button>
  );

  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-stretch overflow-hidden rounded-xl border transition-colors",
        running ? "border-danger/40 bg-danger/5" : "border-line hover:border-line-strong",
      )}
    >
      {main}
      {done.length > 0 && (
        <Popover.Root>
          <Popover.Trigger
            aria-label={t("streams.recordings.count", {
              count: done.length,
              value: NUMBER.format(done.length),
            })}
            title={t("streams.recordings.title")}
            className="inline-flex items-center gap-1 border-l border-line px-2.5 text-xs font-medium text-fg-muted tabular-nums transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
          >
            {NUMBER.format(done.length)}
            <IconChevronDown className="size-3.5" aria-hidden />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              align="end"
              sideOffset={8}
              className="z-50 max-h-96 w-80 overflow-y-auto rounded-xl border border-line bg-surface p-4 shadow-overlay data-[state=open]:animate-pop-in"
            >
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold">{t("streams.recordings.title")}</h3>
                <span
                  className="text-xs text-fg-subtle tabular-nums"
                  title={t("streams.recordings.keptHelp", { value: RECORDINGS_KEPT })}
                >
                  {t("streams.recordings.kept", {
                    count: done.length,
                    max: RECORDINGS_KEPT,
                  })}
                </span>
              </div>
              <RecordingList stream={stream} projectId={projectId} done={done} />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
    </div>
  );
}
