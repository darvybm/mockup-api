import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconDownload,
  IconEdit,
  IconMore,
  IconPlay,
  IconPlus,
  IconRepeat,
  IconStop,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { HelpHint } from "@/components/ui/HelpHint";
import { toast } from "@/components/ui/toast";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { useNow } from "@/features/streams/stream-live";
import { cn } from "@/lib/cn";

import type { Scenario } from "./api";
import { SequenceDialog } from "./SequenceDialog";
import { clock, durationLabel } from "./sequence-time";
import { useDeleteSequence, useRunSequence, useSequences, type Sequence } from "./sequences-api";

/**
 * How far into its step a running sequence is, counted forward each second from the server's
 * last answer, so the bar moves smoothly between refreshes.
 */
function useLivePosition(sequence: Sequence, updatedAt: number) {
  const now = useNow(1000, sequence.running);
  const current = sequence.current;
  if (!sequence.running || !current) return null;
  const step = sequence.steps[current.step];
  const remaining = Math.max(0, current.remainingSeconds - (now - updatedAt) / 1000);
  const share = step ? 1 - remaining / step.seconds : 0;
  return { ...current, remaining, share: Math.min(1, Math.max(0, share)) };
}

function SequenceCard({
  sequence,
  scenarios,
  updatedAt,
  projectId,
  onEdit,
  onExport,
  onDelete,
}: {
  sequence: Sequence;
  scenarios: Scenario[];
  updatedAt: number;
  projectId: string;
  onEdit: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const run = useRunSequence(projectId);
  const position = useLivePosition(sequence, updatedAt);
  const nameOf = (id: string | null) =>
    (id && scenarios.find((scenario) => scenario.id === id)?.name) ||
    t("scenarios.sequences.noScenario");
  const total = sequence.steps.reduce((sum, step) => sum + step.seconds, 0);
  const currentStep = position ? sequence.steps[position.step] : undefined;

  return (
    <li className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1">
          <p className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold">{sequence.name}</span>
            {sequence.running && (
              <Badge tone="success" dot>
                {t("scenarios.sequences.running")}
              </Badge>
            )}
          </p>
          <p className="flex items-center gap-1.5 text-sm text-fg-muted">
            {sequence.loop && <IconRepeat className="size-4 text-fg-subtle" aria-hidden />}
            {t(sequence.loop ? "scenarios.sequences.summaryLoop" : "scenarios.sequences.summary", {
              count: sequence.steps.length,
              total: durationLabel(total, t),
            })}
          </p>
        </div>
        <Button
          variant="secondary"
          disabled={run.isPending}
          onClick={() =>
            run.mutate(sequence.running ? null : sequence.id, {
              onSuccess: () =>
                toast.success(
                  t(
                    sequence.running
                      ? "scenarios.sequences.toasts.stopped"
                      : "scenarios.sequences.toasts.started",
                  ),
                  sequence.name,
                ),
            })
          }
          className="gap-2 rounded-xl"
        >
          {sequence.running ? (
            <IconStop className="size-4" aria-hidden />
          ) : (
            <IconPlay className="size-4" aria-hidden />
          )}
          {t(sequence.running ? "scenarios.sequences.stop" : "scenarios.sequences.start")}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("scenarios.sequences.menu", { name: sequence.name })}
            className="grid size-10 place-items-center rounded-xl text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
          >
            <IconMore className="size-5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem icon={<IconEdit />} onSelect={onEdit}>
              {t("scenarios.sequences.edit")}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<IconDownload />} onSelect={onExport}>
              {t("portability.menuExport")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<IconDelete />} tone="danger" onSelect={onDelete}>
              {t("scenarios.sequences.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* The steps as one bar, each as long as it lasts; the current one fills as time passes. */}
      <ol aria-label={t("scenarios.sequences.steps")} className="flex h-10 w-full gap-1">
        {sequence.steps.map((step, index) => {
          const current = position?.step === index;
          const done = position !== null && index < position.step;
          return (
            <li
              // oxlint-disable-next-line react/no-array-index-key -- steps have no id; their place is what they are
              key={index}
              style={{ flexGrow: step.seconds }}
              title={`${nameOf(step.scenarioId)}: ${durationLabel(step.seconds, t)}`}
              aria-current={current ? "step" : undefined}
              className={cn(
                "relative flex min-w-6 basis-0 items-center overflow-hidden rounded-lg px-2 text-xs",
                step.scenarioId ? "bg-success/12 text-success" : "bg-subtle text-fg-muted",
                current && "ring-2 ring-brand ring-inset",
                done && "opacity-50",
              )}
            >
              {current && (
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 bg-brand/15 transition-[width] duration-1000 ease-linear"
                  style={{ width: `${position.share * 100}%` }}
                />
              )}
              <span className="relative truncate font-medium">{nameOf(step.scenarioId)}</span>
            </li>
          );
        })}
      </ol>

      {position && currentStep && (
        <p className="text-sm text-fg-muted tabular-nums" aria-live="polite">
          {t(sequence.loop ? "scenarios.sequences.nowLoop" : "scenarios.sequences.now", {
            step: position.step + 1,
            count: sequence.steps.length,
            name: nameOf(currentStep.scenarioId),
            left: clock(position.remaining),
            round: position.round,
          })}
        </p>
      )}
    </li>
  );
}

/**
 * Sequences of the project's scenarios: each step serves a scenario for a while, one after the
 * other, once or over and over, for demos and resilience tests.
 */
export function SequencesSection({
  projectId,
  scenarios,
}: {
  projectId: string;
  scenarios: Scenario[];
}) {
  const { t } = useTranslation();
  const sequences = useSequences(projectId);
  const remove = useDeleteSequence(projectId);
  const [editing, setEditing] = useState<Sequence | "new" | null>(null);
  const [deleting, setDeleting] = useState<Sequence | null>(null);
  const [exporting, setExporting] = useState<Sequence | null>(null);

  return (
    <section aria-labelledby="scenario-sequences" className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center gap-2 px-1">
        <h2 id="scenario-sequences" className="text-[15px] font-semibold">
          {t("scenarios.sequences.title")}
        </h2>
        <HelpHint label={t("scenarios.sequences.title")}>{t("scenarios.sequences.help")}</HelpHint>
      </div>
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {sequences.data?.map((sequence) => (
          <SequenceCard
            key={sequence.id}
            sequence={sequence}
            scenarios={scenarios}
            updatedAt={sequences.dataUpdatedAt}
            projectId={projectId}
            onEdit={() => setEditing(sequence)}
            onExport={() => setExporting(sequence)}
            onDelete={() => setDeleting(sequence)}
          />
        ))}
        <li>
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong px-5 py-4 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg"
          >
            <IconPlus className="size-4" aria-hidden />
            {t("scenarios.sequences.new")}
          </button>
        </li>
      </ul>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        {editing !== null && (
          <SequenceDialog
            projectId={projectId}
            scenarios={scenarios}
            sequence={editing === "new" ? undefined : editing}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>

      <ExportDialog
        projectId={projectId}
        open={exporting !== null}
        onOpenChange={(open) => !open && setExporting(null)}
        title={t("portability.export.title", { name: exporting?.name ?? "" })}
        items={exporting ? [{ kind: "sequence", id: exporting.id }] : []}
      />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent
          title={t("scenarios.sequences.confirmDelete", { name: deleting?.name ?? "" })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() =>
                  deleting &&
                  remove.mutate(deleting.id, {
                    onSuccess: () => {
                      toast.success(t("scenarios.sequences.toasts.deleted"), deleting.name);
                      setDeleting(null);
                    },
                  })
                }
              >
                {t("scenarios.sequences.delete")}
              </Button>
            </>
          }
        />
      </Dialog>
    </section>
  );
}
