import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import {
  IconGlobe,
  IconLink,
  IconShield,
  IconWarning,
  NavProjects,
  TabBehavior,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { useProject } from "@/features/projects/api";

import { AuthSection } from "./AuthSection";
import { CorsSection } from "./CorsSection";
import { DangerSection } from "./DangerSection";
import { GeneralSection } from "./GeneralSection";
import { MockUrlSection } from "./MockUrlSection";
import { ResponsesSection } from "./ResponsesSection";
import { SettingsIndex } from "./SettingsIndex";

const SECTIONS = [
  { id: "general", icon: NavProjects },
  { id: "url", icon: IconLink },
  { id: "auth", icon: IconShield },
  { id: "responses", icon: TabBehavior },
  { id: "cors", icon: IconGlobe },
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
          className="pointer-events-none absolute -inset-x-6 -top-6 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px]"
        />
        <div className="relative flex flex-col gap-2">
          <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
            <span aria-hidden className="inline-flex gap-[3px]">
              <span className="size-1 rounded-full bg-brand" />
              <span className="size-1 rounded-full bg-brand/70" />
              <span className="size-1 rounded-full bg-brand/40" />
            </span>
            {project.data?.name ?? "…"}
          </span>
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
            {t("nav.settings")}
          </h1>
        </div>
      </div>

      {project.isPending ? (
        <div className="grid gap-8 lg:grid-cols-[208px_minmax(0,1fr)]">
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
        <div className="grid items-start gap-8 lg:grid-cols-[208px_minmax(0,1fr)]">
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
            <DangerSection project={project.data} />
          </div>
        </div>
      )}
    </div>
  );
}
