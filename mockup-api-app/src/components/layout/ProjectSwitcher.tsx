import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconCheck, IconSelector, NavProjects } from "@/components/icons";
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

/** Shows the open project and jumps to another one, staying in the console. */
export function ProjectSwitcher({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const project = useProject(projectId);
  const projects = useProjects();

  if (project.isPending) {
    return <Skeleton className="h-11 w-full" />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-left transition-colors hover:border-line-strong"
        aria-label={t("nav.switchProject")}
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-soft text-xs font-semibold text-brand-soft-fg uppercase">
          {project.data?.name.slice(0, 2)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{project.data?.name ?? "—"}</span>
          <span className="truncate font-mono text-[11px] text-fg-subtle">
            /m/{project.data?.publicId}
          </span>
        </span>
        <IconSelector className="size-4 shrink-0 text-fg-subtle" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width)">
        <DropdownMenuLabel>{t("nav.projects")}</DropdownMenuLabel>
        {projects.data?.content.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onSelect={() => void navigate(`/app/projects/${item.id}`)}
            icon={item.id === projectId ? <IconCheck className="text-brand-text" /> : <span />}
          >
            <span className="truncate">{item.name}</span>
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
