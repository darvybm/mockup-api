import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import {
  IconDownload,
  IconGlobe,
  IconLink,
  IconServer,
  IconShield,
  IconWarning,
  NavProjects,
  NavSnapshots,
  TabBehavior,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useProject } from "@/features/projects/api";

import { AuthSection } from "./AuthSection";
import { ConnectionsSection } from "./ConnectionsSection";
import { CorsSection } from "./CorsSection";
import { DangerSection } from "./DangerSection";
import { GeneralSection } from "./GeneralSection";
import { MockUrlSection } from "./MockUrlSection";
import { PortabilitySection } from "./PortabilitySection";
import { ResponsesSection } from "./ResponsesSection";
import { SettingsIndex } from "./SettingsIndex";
import { SnapshotsSection } from "./SnapshotsSection";

const SECTIONS = [
  { id: "general", icon: NavProjects },
  { id: "url", icon: IconLink },
  { id: "auth", icon: IconShield },
  { id: "responses", icon: TabBehavior },
  { id: "cors", icon: IconGlobe },
  { id: "connections", icon: IconServer },
  { id: "snapshots", icon: NavSnapshots },
  { id: "portability", icon: IconDownload },
  { id: "danger", icon: IconWarning },
] as const;

/**
 * A project's settings: a side index of the sections and, next to it, one card per section, each
 * saved on its own because the server keeps them apart.
 */
export function ProjectSettingsPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);

  return (
    <div className="flex flex-col gap-8">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-2">
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
            {t("nav.settings")}
          </h1>
        </div>
      </div>

      {project.isPending ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[208px_minmax(0,1fr)]">
          <Skeleton className="hidden h-64 rounded-2xl lg:block" />
          <div className="flex flex-col gap-5">
            <Skeleton className="h-36 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-72 rounded-2xl" />
          </div>
        </div>
      ) : project.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("settings.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void project.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[208px_minmax(0,1fr)]">
          <SettingsIndex
            className="top-20"
            entries={SECTIONS.map(({ id, icon }) => ({
              id,
              icon,
              label: t(`settings.sections.${id}`),
              tone: id === "danger" ? "danger" : "default",
            }))}
          />

          <div className="flex max-w-3xl flex-col gap-5">
            <GeneralSection project={project.data} />
            <MockUrlSection project={project.data} />
            <AuthSection project={project.data} />
            <ResponsesSection project={project.data} />
            <CorsSection project={project.data} />
            <ConnectionsSection projectId={project.data.id} />
            <SnapshotsSection project={project.data} />
            <PortabilitySection project={project.data} />
            <DangerSection project={project.data} />
          </div>
        </div>
      )}
    </div>
  );
}
