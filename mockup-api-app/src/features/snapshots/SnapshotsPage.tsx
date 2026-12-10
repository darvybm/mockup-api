import { useDeferredValue, useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import { IconPlus, IconStartImport, IllustrationSearch, NavSnapshots } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { FilterPills } from "@/components/ui/FilterPills";
import { HelpHint } from "@/components/ui/HelpHint";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";

import {
  exportSnapshot,
  useCreateSnapshot,
  useDeleteSnapshot,
  useImportSnapshot,
  useRenameSnapshot,
  useRestoreSnapshot,
  useSnapshots,
  type SnapshotFile,
  type SnapshotSummary,
} from "./api";
import { SnapshotCard, type SnapshotIntent } from "./SnapshotCard";
import { SnapshotCompareDialog, SnapshotNameDialog } from "./SnapshotDialogs";
import { useSnapshotTitle } from "./snapshot-title";
import { useUndoToast } from "./use-undo";

type KindFilter = "all" | "manual" | "auto";
type Open = { intent: Exclude<SnapshotIntent, "download">; snapshot: SnapshotSummary } | null;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

const fileName = (name: string) =>
  `${
    normalize(name)
      .replaceAll(/[^a-z0-9]+/g, "-")
      .replaceAll(/^-|-$/g, "") || "snapshot"
  }.snapshot.json`;

const isSnapshotFile = (value: unknown): value is SnapshotFile =>
  typeof value === "object" &&
  value !== null &&
  (value as { format?: unknown }).format === "mockupapi.snapshot" &&
  Array.isArray((value as { resources?: unknown }).resources);

/** Saved states of a project's data: save one, go back to it, compare it or share it as a file. */
export function SnapshotsPage() {
  const { t, i18n } = useTranslation();
  const { projectId = "" } = useParams();
  const snapshots = useSnapshots(projectId);
  const create = useCreateSnapshot(projectId);
  const importSnapshot = useImportSnapshot(projectId);
  const rename = useRenameSnapshot(projectId);
  const remove = useDeleteSnapshot(projectId);
  const restore = useRestoreSnapshot(projectId);
  const undo = useUndoToast(projectId);
  const titleOf = useSnapshotTitle();
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  // The suggested name of a new snapshot, while its dialog is open.
  const [creating, setCreating] = useState<string | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const search = normalize(useDeferredValue(query).trim());

  const all = snapshots.data ?? [];
  const autoCount = all.filter((snapshot) => snapshot.kind === "AUTO").length;
  const visible = all
    .filter((snapshot) => kind === "all" || (kind === "auto") === (snapshot.kind === "AUTO"))
    .filter((snapshot) => normalize(titleOf(snapshot)).includes(search));
  const close = () => setOpen(null);
  const openTitle = open ? titleOf(open.snapshot) : "";

  const download = (snapshot: SnapshotSummary) =>
    void exportSnapshot(projectId, snapshot.id)
      .then((file) => {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
        );
        const link = Object.assign(document.createElement("a"), {
          href: url,
          download: fileName(titleOf(snapshot)),
        });
        link.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => toast.error(t("snapshots.toasts.downloadFailed"), titleOf(snapshot)));

  const onAction = (intent: SnapshotIntent, snapshot: SnapshotSummary) => {
    if (intent === "download") download(snapshot);
    else setOpen({ intent, snapshot });
  };

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      parsed = null;
    }
    if (!isSnapshotFile(parsed)) {
      toast.error(t("snapshots.toasts.invalidFile"), file.name);
      return;
    }
    importSnapshot.mutate(parsed, {
      onSuccess: (snapshot) => toast.success(t("snapshots.toasts.imported"), snapshot.name),
      onError: () => toast.error(t("snapshots.toasts.importFailed"), file.name),
    });
  };

  const saveButton = (
    <button
      type="button"
      onClick={() =>
        setCreating(
          t("snapshots.create.defaultName", {
            date: new Date().toLocaleString(i18n.language, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          }),
        )
      }
      className="group/new inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
    >
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("snapshots.save")}
    </button>
  );
  const importButton = (
    <button
      type="button"
      onClick={() => fileInput.current?.click()}
      disabled={importSnapshot.isPending}
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line-strong px-4 text-[15px] font-medium text-fg transition-colors hover:bg-subtle disabled:opacity-60"
    >
      <IconStartImport className="size-[18px]" aria-hidden />
      {t("snapshots.import")}
    </button>
  );

  const toolbar = (
    <FilterBar
      filters={
        <FilterPills
          legend={t("snapshots.filter.legend")}
          name="snapshot-kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: "all", label: t("snapshots.filter.all"), count: all.length },
            { value: "manual", label: t("snapshots.filter.manual"), count: all.length - autoCount },
            { value: "auto", label: t("snapshots.filter.auto"), count: autoCount },
          ]}
        />
      }
    >
      <SearchInput
        value={query}
        onChange={setQuery}
        label={t("snapshots.search")}
        className="min-w-0 flex-1 md:w-64 md:flex-none"
      />
    </FilterBar>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <span className="flex items-center gap-2">
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("nav.snapshots")}
            </h1>
            <HelpHint label={t("snapshots.helpLabel")}>{t("snapshots.help")}</HelpHint>
          </span>
          {all.length > 0 && (
            <div className="flex flex-wrap gap-3">
              {importButton}
              {saveButton}
            </div>
          )}
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => void onFile(event)}
      />

      {snapshots.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : snapshots.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("snapshots.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void snapshots.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={NavSnapshots}
          title={t("snapshots.empty.title")}
          description={t("snapshots.empty.description")}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              {importButton}
              {saveButton}
            </div>
          }
        />
      ) : (
        <>
          {toolbar}
          {visible.length === 0 ? (
            <EmptyState icon={IllustrationSearch} title={t("snapshots.noResults")} />
          ) : (
            <ul className="flex flex-col gap-3">
              {visible.map((snapshot) => (
                <li key={snapshot.id}>
                  <SnapshotCard snapshot={snapshot} onAction={onAction} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog open={creating !== null} onOpenChange={(next) => !next && setCreating(null)}>
        {creating !== null && (
          <SnapshotNameDialog
            title={t("snapshots.create.title")}
            submitLabel={t("snapshots.create.submit")}
            initialName={creating}
            pending={create.isPending}
            onSubmit={(name) =>
              create.mutate(name, {
                onSuccess: () => {
                  setCreating(null);
                  toast.success(t("snapshots.toasts.created"), name);
                },
                onError: () => toast.error(t("snapshots.toasts.createFailed"), name),
              })
            }
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "rename"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "rename" && (
          <SnapshotNameDialog
            title={t("snapshots.renameTitle")}
            submitLabel={t("common.save")}
            initialName={openTitle}
            pending={rename.isPending}
            onSubmit={(name) =>
              rename.mutate(
                { id: open.snapshot.id, name },
                {
                  onSuccess: () => {
                    close();
                    toast.success(t("snapshots.toasts.renamed"), name);
                  },
                  onError: () => toast.error(t("snapshots.toasts.renameFailed"), openTitle),
                },
              )
            }
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "compare"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "compare" && (
          <SnapshotCompareDialog
            projectId={projectId}
            snapshot={open.snapshot}
            title={openTitle}
            onRestore={() => setOpen({ intent: "restore", snapshot: open.snapshot })}
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "restore"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "restore" && (
          <DialogContent
            title={t("snapshots.confirmRestore.title", { name: openTitle })}
            description={t("snapshots.confirmRestore.description")}
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary">{t("common.cancel")}</Button>
                </DialogClose>
                <Button
                  disabled={restore.isPending}
                  onClick={() =>
                    restore.mutate(open.snapshot.id, {
                      onSuccess: (result) => {
                        close();
                        undo(
                          t("snapshots.toasts.restored"),
                          t("snapshots.records", { count: result.restoredRecords }),
                          result.backup?.id ?? null,
                        );
                      },
                      onError: () => toast.error(t("snapshots.toasts.restoreFailed"), openTitle),
                    })
                  }
                >
                  {t("snapshots.restore")}
                </Button>
              </>
            }
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "delete"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "delete" && (
          <DialogContent
            title={t("snapshots.confirmDelete.title")}
            description={t("snapshots.confirmDelete.description", { name: openTitle })}
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary">{t("common.cancel")}</Button>
                </DialogClose>
                <Button
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(open.snapshot.id, {
                      onSuccess: () => {
                        close();
                        toast.success(t("snapshots.toasts.deleted"), openTitle);
                      },
                      onError: () => toast.error(t("snapshots.toasts.deleteFailed"), openTitle),
                    })
                  }
                >
                  {t("snapshots.delete")}
                </Button>
              </>
            }
          />
        )}
      </Dialog>
    </div>
  );
}
