import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconEdit, NavProjects } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import type { Project } from "@/features/projects/api";
import { ProjectBadge } from "@/features/projects/ProjectBadge";
import { ProjectFormDialog } from "@/features/projects/ProjectFormDialog";

import { SettingsSection } from "./SettingsSection";

/** Name, description, color and icon, edited in the same dialog as in the projects view. */
export function GeneralSection({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(false);
  const created = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(
    new Date(project.createdAt),
  );

  return (
    <SettingsSection
      id="general"
      icon={NavProjects}
      title={t("settings.sections.general")}
      aside={
        <Button variant="secondary" size="sm" className="gap-2" onClick={() => setEditing(true)}>
          <IconEdit className="size-4" aria-hidden />
          {t("projects.card.edit")}
        </Button>
      }
    >
      <div className="flex items-start gap-4">
        <ProjectBadge
          project={project}
          className="size-12 rounded-t-[12px] rounded-b-[6px] [&_svg]:size-6"
        />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate text-lg font-semibold tracking-tight">{project.name}</p>
          <p className="text-sm text-fg-muted">
            {project.description || (
              <span className="text-fg-subtle">{t("settings.general.noDescription")}</span>
            )}
          </p>
          <p className="mt-1 text-xs text-fg-subtle">
            {t("settings.general.created", { date: created })}
          </p>
        </div>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        {editing && <ProjectFormDialog project={project} onDone={() => setEditing(false)} />}
      </Dialog>
    </SettingsSection>
  );
}
