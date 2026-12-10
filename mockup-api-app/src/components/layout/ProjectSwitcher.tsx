import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconSelector, NavProjects } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Skeleton } from "@/components/ui/Skeleton";
import { useProject, useProjects } from "@/features/projects/api";
import { ProjectBadge } from "@/features/projects/ProjectBadge";
import { cn } from "@/lib/cn";

/** Shows the open project and jumps to another one, staying in the console. */
export function ProjectSwitcher({
  projectId,
  compact = false,
}: {
  projectId: string | undefined;
  /** Only the project's tab (collapsed sidebar). */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const project = useProject(projectId);
  const projects = useProjects();

  if (projectId && project.isPending) {
    return <Skeleton className="h-[54px] w-full" />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          "flex w-full items-center gap-2.5 rounded-xl border bg-surface py-2 text-left transition-colors",
          compact ? "justify-center px-0" : "px-2.5",
          projectId
            ? "border-line hover:border-line-strong"
            : "border-dashed border-line-strong hover:border-brand hover:bg-brand-soft/40",
        )}
        aria-label={t("nav.switchProject")}
      >
        {project.data ? (
          <>
            <ProjectBadge project={project.data} />
            <span className={cn("flex min-w-0 flex-1 flex-col", compact && "sr-only")}>
              <span className="truncate text-sm font-medium">{project.data.name}</span>
              <span className="truncate font-mono text-[11px] text-fg-subtle">
                /m/{project.data.publicId}
              </span>
            </span>
          </>
        ) : (
          <>
            {/* The first projects' tabs, stacked, invite to pick one. */}
            {compact ? (
              <NavProjects className="size-5 text-fg-subtle" aria-hidden />
            ) : (
              <span aria-hidden className="flex shrink-0">
                {(projects.data?.content ?? []).slice(0, 3).map((item, index) => (
                  <ProjectBadge
                    key={item.id}
                    project={item}
                    size="sm"
                    className={cn("ring-2 ring-surface", index > 0 && "-ml-1.5")}
                  />
                ))}
              </span>
            )}
            <span className={cn("flex min-w-0 flex-1 flex-col", compact && "sr-only")}>
              <span className="truncate text-sm font-medium">{t("nav.pickProject")}</span>
              <span className="truncate text-[11px] text-fg-subtle">
                {t("nav.pickProjectCount", { count: projects.data?.content.length ?? 0 })}
              </span>
            </span>
          </>
        )}
        {!compact && <IconSelector className="size-4 shrink-0 text-fg-subtle" />}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        side={compact ? "right" : "bottom"}
        className={compact ? "w-64" : "w-(--radix-dropdown-menu-trigger-width)"}
      >
        <DropdownMenuLabel>{t("nav.projects")}</DropdownMenuLabel>
        {projects.data?.content.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => void navigate(`/app/projects/${item.id}`)}
            icon={<ProjectBadge project={item} size="sm" />}
            className={
              item.id === projectId ? "bg-brand-soft/60 font-medium text-brand-soft-fg" : undefined
            }
          >
            <span className="flex-1 truncate">{item.name}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<NavProjects />} onSelect={() => void navigate("/app/projects")}>
          {t("nav.allProjects")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
