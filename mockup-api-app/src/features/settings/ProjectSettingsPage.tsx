import { useEffect, useState } from "react";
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
import { cn } from "@/lib/cn";

import { AuthSection } from "./AuthSection";
import { CorsSection } from "./CorsSection";
import { DangerSection } from "./DangerSection";
import { GeneralSection } from "./GeneralSection";
import { MockUrlSection } from "./MockUrlSection";
import { ResponsesSection } from "./ResponsesSection";

const SECTIONS = [
  { id: "general", icon: NavProjects },
  { id: "url", icon: IconLink },
  { id: "auth", icon: IconShield },
  { id: "responses", icon: TabBehavior },
  { id: "cors", icon: IconGlobe },
  { id: "danger", icon: IconWarning },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

/** The section in view: the last one whose top has passed just under the top bar. */
function useSectionInView(ready: boolean): SectionId {
  const [current, setCurrent] = useState<SectionId>("general");
  useEffect(() => {
    if (!ready) return undefined;
    const update = () => {
      const line = 160;
      let next: SectionId = "general";
      for (const { id } of SECTIONS) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) next = id;
      }
      // At the bottom of the page the last sections cannot reach the line; take the last one.
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setCurrent(atBottom ? "danger" : next);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ready]);
  return current;
}

/**
 * A project's settings: a side index of the sections and, next to it, one card per section, each
 * saved on its own because the server keeps them apart.
 */
export function ProjectSettingsPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);
  const current = useSectionInView(project.isSuccess);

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
          <nav aria-label={t("settings.index")} className="sticky top-20 hidden lg:block">
            <ul className="flex flex-col gap-0.5 border-l border-line">
              {SECTIONS.map(({ id, icon: Icon }) => {
                const active = id === current;
                return (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      aria-current={active ? "location" : undefined}
                      onClick={(event) => {
                        event.preventDefault();
                        document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
                        history.replaceState(null, "", `#${id}`);
                      }}
                      className={cn(
                        "-ml-px flex h-9 items-center gap-2.5 border-l-2 pl-4 text-sm transition-colors",
                        active
                          ? "border-brand font-medium text-fg"
                          : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg",
                        id === "danger" && !active && "text-danger/80 hover:text-danger",
                        id === "danger" && active && "border-danger text-danger",
                      )}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden />
                      {t(`settings.sections.${id}`)}
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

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
