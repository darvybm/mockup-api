import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { toast } from "@/components/ui/toast";

import { useRestoreSnapshot } from "./api";

/**
 * Shows that a change to the records went through and, when the server kept a snapshot just
 * before it, offers to undo it by restoring that snapshot.
 */
export function useUndoToast(projectId: string) {
  const { t } = useTranslation();
  const restore = useRestoreSnapshot(projectId);
  return (title: string, description: ReactNode, snapshotId: string | null) =>
    toast.success(
      title,
      description,
      snapshotId
        ? {
            label: t("snapshots.undo.action"),
            onClick: () =>
              restore.mutate(snapshotId, {
                onSuccess: () => toast.success(t("snapshots.undo.done")),
                onError: () => toast.error(t("snapshots.undo.failed")),
              }),
          }
        : undefined,
    );
}
