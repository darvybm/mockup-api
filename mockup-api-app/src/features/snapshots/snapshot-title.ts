import { useTranslation } from "react-i18next";

import type { SnapshotSummary } from "./api";

/**
 * What a snapshot is called on screen. An automatic one says what it was taken before, such as
 * "Antes de regenerar Capturas"; renaming it makes it a manual one with its own name.
 */
export function useSnapshotTitle() {
  const { t } = useTranslation();
  return (snapshot: SnapshotSummary) =>
    snapshot.kind === "AUTO" && snapshot.action
      ? t(`snapshots.reason.${snapshot.action}`, { target: snapshot.actionTarget ?? "" })
      : snapshot.name;
}
