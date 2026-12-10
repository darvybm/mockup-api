import { useTranslation } from "react-i18next";

import {
  IconCompare,
  IconDelete,
  IconDownload,
  IconEdit,
  IconMore,
  IconRestore,
  NavSnapshots,
} from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { relativeTime } from "@/lib/relative-time";

import type { SnapshotSummary } from "./api";
import { useSnapshotTitle } from "./snapshot-title";

export type SnapshotIntent = "restore" | "compare" | "download" | "rename" | "delete";

interface SnapshotCardProps {
  snapshot: SnapshotSummary;
  onAction: (intent: SnapshotIntent, snapshot: SnapshotSummary) => void;
}

/** One saved state of the project's data, with restoring at hand and the rest in a menu. */
export function SnapshotCard({ snapshot, onAction }: SnapshotCardProps) {
  const { t, i18n } = useTranslation();
  const title = useSnapshotTitle()(snapshot);
  const created = new Date(snapshot.createdAt);

  return (
    <div className="flex items-start gap-4 rounded-2xl bg-surface px-5 py-4 shadow-card">
      <NavSnapshots className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 text-[15px] font-semibold break-words text-fg">{title}</span>
          {snapshot.kind === "AUTO" && (
            <span className="rounded-full border border-line px-2 py-0.5 text-xs text-fg-muted">
              {t("snapshots.auto")}
            </span>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted tabular-nums">
          <time dateTime={snapshot.createdAt} title={created.toLocaleString(i18n.language)}>
            {relativeTime(snapshot.createdAt, i18n.language)}
          </time>
          <span>{t("snapshots.resources", { count: snapshot.resourceCount })}</span>
          <span>{t("snapshots.records", { count: snapshot.recordCount })}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1 self-center">
        <button
          type="button"
          onClick={() => onAction("restore", snapshot)}
          aria-label={t("snapshots.restoreNamed", { name: title })}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle"
        >
          <IconRestore className="size-4 text-fg-subtle" aria-hidden />
          <span className="hidden sm:inline">{t("snapshots.restore")}</span>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("snapshots.actions", { name: title })}
            className="grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
          >
            <IconMore className="size-5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem icon={<IconCompare />} onSelect={() => onAction("compare", snapshot)}>
              {t("snapshots.compare.menu")}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<IconDownload />}
              onSelect={() => onAction("download", snapshot)}
            >
              {t("snapshots.download")}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<IconEdit />} onSelect={() => onAction("rename", snapshot)}>
              {t("snapshots.rename")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              tone="danger"
              icon={<IconDelete />}
              onSelect={() => onAction("delete", snapshot)}
            >
              {t("snapshots.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
