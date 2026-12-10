import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconDownload, IconUpload } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { ImportDialog } from "@/features/portability/ImportDialog";
import type { Project } from "@/features/projects/api";

import { SettingsSection } from "./SettingsSection";

/** The whole project as a MockupAPI file, and a file's pieces added to the project. */
export function PortabilitySection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<"export" | "import" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <SettingsSection
      id="portability"
      icon={IconDownload}
      title={t("settings.sections.portability")}
      help={t("settings.portability.help")}
    >
      <div className="flex flex-col divide-y divide-line">
        <Row
          title={t("settings.portability.export")}
          summary={t("settings.portability.exportSummary")}
          action={
            <Button variant="secondary" className="gap-2" onClick={() => setDialog("export")}>
              <IconDownload className="size-4" aria-hidden />
              {t("portability.menuExport")}
            </Button>
          }
        />
        <Row
          title={t("settings.portability.import")}
          summary={t("settings.portability.importSummary")}
          action={
            <Button variant="secondary" className="gap-2" onClick={() => setDialog("import")}>
              <IconUpload className="size-4" aria-hidden />
              {t("portability.menuImport")}
            </Button>
          }
        />
      </div>

      <ExportDialog
        projectId={project.id}
        open={dialog === "export"}
        onOpenChange={close}
        title={t("portability.export.projectTitle")}
        items={null}
        withRecords
        asyncApi
      />
      <ImportDialog projectId={project.id} open={dialog === "import"} onOpenChange={close} />
    </SettingsSection>
  );
}

function Row({ title, summary, action }: { title: string; summary: string; action: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-sm text-fg-muted">{summary}</p>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}
