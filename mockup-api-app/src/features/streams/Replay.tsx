import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconChevronDown, IconFile, IconUpload, IconWarning } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { HelpHint } from "@/components/ui/HelpHint";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Switch } from "@/components/ui/Switch";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import {
  REPLAY_MAX_BYTES,
  useStreamRecordings,
  useUploadReplayFile,
  type ReplayFile,
  type StreamRecording,
  type StreamReplay,
} from "./api";
import { lasted } from "./client-agent";
import { STARTED } from "./Recordings";
import { NUMBER } from "./stream-format";

const SPEEDS = [1, 2, 10] as const;
const ACCEPT = ".ndjson,.jsonl,.json,.csv,.txt";

/** How it plays, kept while another file or recording is picked. */
type Playback = Pick<StreamReplay, "timing" | "speed" | "loop">;
const DEFAULT_PLAYBACK: Playback = { timing: "ORIGINAL", speed: 1, loop: true };

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {children}
    </section>
  );
}

/** A row of the playback settings: its name on the left, its control on the right. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
      <span className="text-sm text-fg">{label}</span>
      {children}
    </div>
  );
}

/**
 * The events a stream plays back, instead of making them: a file uploaded (NDJSON or CSV) or one
 * of its recordings, with how they are spaced, how fast, and whether they start over at the end.
 */
export function ReplayEditor({
  projectId,
  streamId,
  replay,
  onChange,
  onSample,
  showErrors,
}: {
  projectId: string;
  streamId: string;
  replay: StreamReplay | null;
  onChange: (replay: StreamReplay | null) => void;
  /** The first events of a file just read, for the example on the side. */
  onSample: (events: Record<string, unknown>[] | null) => void;
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const upload = useUploadReplayFile(projectId, streamId);
  const recordings = (useStreamRecordings(projectId, streamId).data ?? []).filter(
    (recording) => recording.status === "DONE" && recording.events > 0,
  );
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What the file just read left out; gone once another is picked.
  const [skipped, setSkipped] = useState<ReplayFile["skipped"]>([]);
  const playback = useRef<Playback>(replay ?? DEFAULT_PLAYBACK);

  const pick = (next: Omit<StreamReplay, keyof Playback>) => {
    const { timing, speed, loop } = playback.current;
    onChange({
      ...next,
      // Without times a file can only follow the rhythm.
      timing: next.durationSeconds === null ? "RHYTHM" : timing,
      speed,
      loop,
    });
  };
  const set = (patch: Partial<Playback>) => {
    if (!replay) return;
    playback.current = { ...playback.current, ...patch };
    onChange({ ...replay, ...patch });
  };

  const read = async (file: File) => {
    setError(null);
    if (file.size > REPLAY_MAX_BYTES) {
      setError(t("streams.replay.tooLarge"));
      return;
    }
    const content = await file.text();
    upload.mutate(
      { name: file.name, content },
      {
        onSuccess: (summary) => {
          setSkipped(summary.skipped);
          onSample(summary.sample);
          pick({
            from: "FILE",
            id: summary.id,
            name: summary.name,
            events: summary.events,
            durationSeconds: summary.durationSeconds,
          });
        },
        onError: (cause) =>
          setError(
            cause instanceof ApiError && cause.status === 400
              ? t("streams.replay.unreadable")
              : t("streams.replay.uploadFailed"),
          ),
      },
    );
  };

  const pickRecording = (recording: StreamRecording) => {
    setSkipped([]);
    onSample(null);
    pick({
      from: "RECORDING",
      id: recording.id,
      name: STARTED.format(new Date(recording.startedAt)),
      events: recording.events,
      durationSeconds: Math.round(
        (Date.parse(recording.endedAt ?? recording.startedAt) - Date.parse(recording.startedAt)) /
          1000,
      ),
    });
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void read(file);
  };

  const chooser = (
    <div className="flex flex-col gap-3">
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void read(file);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={upload.isPending}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors",
          dragging ? "border-brand bg-brand-soft/40" : "border-line hover:border-line-strong",
          showErrors && !replay && "border-danger",
        )}
      >
        <IconUpload className="mb-1 size-6 text-fg-subtle" aria-hidden />
        <span className="text-sm font-medium text-fg">
          {upload.isPending ? t("streams.replay.reading") : t("streams.replay.drop")}
        </span>
        <span className="text-xs text-fg-muted">{t("streams.replay.formats")}</span>
      </button>
      {recordings.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-fg-muted">{t("streams.replay.orRecording")}</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="sm">
                {t("streams.replay.pickRecording")}
                <IconChevronDown className="size-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 overflow-y-auto">
              {recordings.map((recording) => (
                <DropdownMenuItem key={recording.id} onSelect={() => pickRecording(recording)}>
                  <span className="flex w-full items-center justify-between gap-4 tabular-nums">
                    {STARTED.format(new Date(recording.startedAt))}
                    <span className="text-xs text-fg-muted">
                      {t("streams.recordings.events", {
                        count: recording.events,
                        value: NUMBER.format(recording.events),
                      })}
                    </span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {error && <span className="text-sm text-danger">{error}</span>}
      {showErrors && !replay && !error && (
        <span className="text-sm text-danger">{t("streams.replay.missing")}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <Section title={t("streams.replay.what")}>
        {replay ? (
          <div className="flex items-start gap-3 rounded-2xl bg-surface p-4 shadow-card">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
              <IconFile className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate text-sm font-medium">
                {replay.from === "RECORDING"
                  ? t("streams.replay.recordingName", { name: replay.name })
                  : replay.name}
              </span>
              <span className="flex flex-wrap items-center gap-3 text-xs text-fg-muted tabular-nums">
                <span>
                  {t("streams.recordings.events", {
                    count: replay.events,
                    value: NUMBER.format(replay.events),
                  })}
                </span>
                {replay.durationSeconds !== null && (
                  <span>{lasted(replay.durationSeconds * 1000)}</span>
                )}
                {skipped.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Badge tone="warning">
                      <IconWarning className="size-3.5" aria-hidden />
                      {t("streams.replay.skipped", {
                        count: skipped.length,
                        value: NUMBER.format(skipped.length),
                      })}
                    </Badge>
                    <HelpHint label={t("streams.replay.skippedHelp")}>
                      <ul className="flex flex-col gap-1">
                        {skipped.map((line) => (
                          <li key={line.line}>
                            {t("streams.replay.line", { line: line.line })}{" "}
                            {t(`streams.replay.reasons.${line.reason}`, {
                              defaultValue: line.reason,
                            })}
                          </li>
                        ))}
                      </ul>
                    </HelpHint>
                  </span>
                )}
              </span>
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSkipped([]);
                onSample(null);
                onChange(null);
              }}
            >
              {t("streams.replay.change")}
            </Button>
          </div>
        ) : (
          chooser
        )}
      </Section>

      {replay && (
        <Section title={t("streams.replay.how")}>
          <div className="flex flex-col divide-y divide-line rounded-2xl bg-surface px-5 shadow-card">
            <Row label={t("streams.replay.timing")}>
              {replay.durationSeconds === null ? (
                <span className="text-sm text-fg-muted">{t("streams.replay.noTimes")}</span>
              ) : (
                <SegmentedControl
                  legend={t("streams.replay.timing")}
                  name="replay-timing"
                  value={replay.timing}
                  onChange={(timing) => set({ timing })}
                  options={[
                    { value: "ORIGINAL", label: t("streams.replay.timings.ORIGINAL") },
                    { value: "RHYTHM", label: t("streams.replay.timings.RHYTHM") },
                  ]}
                />
              )}
            </Row>
            {replay.timing === "ORIGINAL" && (
              <Row label={t("streams.replay.speed")}>
                <SegmentedControl
                  legend={t("streams.replay.speed")}
                  name="replay-speed"
                  value={String(replay.speed)}
                  onChange={(speed) =>
                    set({ speed: SPEEDS.find((option) => String(option) === speed) ?? 1 })
                  }
                  options={SPEEDS.map((speed) => ({ value: String(speed), label: `${speed}×` }))}
                />
              </Row>
            )}
            <Row label={t("streams.replay.loop")}>
              <Switch
                checked={replay.loop}
                onCheckedChange={(loop) => set({ loop })}
                aria-label={t("streams.replay.loop")}
              />
            </Row>
          </div>
        </Section>
      )}
    </div>
  );
}
