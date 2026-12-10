import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

import { useSnapshotCompare, type SnapshotResourceDiff, type SnapshotSummary } from "./api";

const NAME_MAX = 80;

interface NameDialogProps {
  title: string;
  submitLabel: string;
  initialName: string;
  pending: boolean;
  onSubmit: (name: string) => void;
}

/** Asks for a snapshot's name, to save a new one or to rename one. */
export function SnapshotNameDialog({
  title,
  submitLabel,
  initialName,
  pending,
  onSubmit,
}: NameDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initialName);
  const [touched, setTouched] = useState(false);
  const trimmed = name.trim();
  const error = touched && trimmed.length === 0 ? t("snapshots.name.required") : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (trimmed.length > 0) onSubmit(trimmed);
  };

  return (
    <DialogContent
      title={title}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="snapshot-name" disabled={pending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="snapshot-name" onSubmit={submit} noValidate>
        <Field label={t("snapshots.name.label")} error={error}>
          {(control) => (
            <Input
              {...control}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- the dialog exists to type the name
              autoFocus
              value={name}
              maxLength={NAME_MAX}
              onChange={(event) => setName(event.target.value)}
              onFocus={(event) => event.target.select()}
            />
          )}
        </Field>
      </form>
    </DialogContent>
  );
}

const STATUS_ORDER: Record<SnapshotResourceDiff["status"], number> = {
  CHANGED: 0,
  ONLY_IN_SNAPSHOT: 1,
  ONLY_NOW: 2,
  SAME: 3,
};

function Changes({ diff }: { diff: SnapshotResourceDiff }) {
  const { t } = useTranslation();
  if (diff.status === "SAME") {
    return <span className="text-fg-subtle">{t("snapshots.compareDialog.same")}</span>;
  }
  if (diff.status === "ONLY_IN_SNAPSHOT") {
    return <span className="text-danger">{t("snapshots.compareDialog.onlyInSnapshot")}</span>;
  }
  if (diff.status === "ONLY_NOW") {
    return <span className="text-fg-muted">{t("snapshots.compareDialog.onlyNow")}</span>;
  }
  const parts = [
    {
      count: diff.added,
      label: t("snapshots.compareDialog.added", { count: diff.added }),
      tone: "text-success",
    },
    {
      count: diff.removed,
      label: t("snapshots.compareDialog.removed", { count: diff.removed }),
      tone: "text-danger",
    },
    {
      count: diff.changed,
      label: t("snapshots.compareDialog.changed", { count: diff.changed }),
      tone: "text-warning",
    },
  ].filter((part) => part.count > 0);
  return (
    <span className="flex flex-wrap justify-end gap-x-3 gap-y-0.5">
      {parts.map((part) => (
        <span key={part.tone} className={part.tone}>
          {part.label}
        </span>
      ))}
    </span>
  );
}

interface CompareDialogProps {
  projectId: string;
  snapshot: SnapshotSummary;
  title: string;
  onRestore: () => void;
}

/** How the data differs now from a snapshot, resource by resource. */
export function SnapshotCompareDialog({
  projectId,
  snapshot,
  title,
  onRestore,
}: CompareDialogProps) {
  const { t } = useTranslation();
  const compare = useSnapshotCompare(projectId, snapshot.id);
  const rows = (compare.data?.resources ?? []).toSorted(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name, "es"),
  );
  const unchanged = rows.length > 0 && rows.every((row) => row.status === "SAME");

  return (
    <DialogContent
      title={t("snapshots.compareDialog.title")}
      description={t("snapshots.compareDialog.description", { name: title })}
      className="max-w-2xl"
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.close")}</Button>
          </DialogClose>
          <Button onClick={onRestore} disabled={unchanged}>
            {t("snapshots.restore")}
          </Button>
        </>
      }
    >
      {compare.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      ) : compare.isError ? (
        <Alert tone="danger">{t("snapshots.compareDialog.error")}</Alert>
      ) : (
        <div className="flex flex-col gap-3">
          {unchanged && (
            <p className="text-sm text-fg-muted">{t("snapshots.compareDialog.allSame")}</p>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-fg-subtle">
                <th className="py-2 pr-3 font-medium">{t("snapshots.compareDialog.resource")}</th>
                <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
                  {t("snapshots.compareDialog.inSnapshot")}
                </th>
                <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">
                  {t("snapshots.compareDialog.now")}
                </th>
                <th className="py-2 pl-3 text-right font-medium">
                  {t("snapshots.compareDialog.changes")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.basePath} className="border-b border-line last:border-0">
                  <th scope="row" className="py-2.5 pr-3 text-left font-medium text-fg">
                    {row.name}
                    <span className="block font-mono text-xs font-normal text-fg-subtle">
                      {row.basePath}
                    </span>
                  </th>
                  <td className="hidden px-3 py-2.5 text-right text-fg-muted tabular-nums sm:table-cell">
                    {row.snapshotCount}
                  </td>
                  <td
                    className={cn(
                      "hidden px-3 py-2.5 text-right tabular-nums sm:table-cell",
                      row.snapshotCount === row.currentCount ? "text-fg-muted" : "text-fg",
                    )}
                  >
                    {row.currentCount}
                  </td>
                  <td className="py-2.5 pl-3 text-right tabular-nums">
                    <Changes diff={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DialogContent>
  );
}
