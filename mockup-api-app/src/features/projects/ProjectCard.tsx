import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { IconArrowRight, IconCopy, IconEdit, IconMore, NavSettings } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { toast } from "@/components/ui/toast";

import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";
import { useInView } from "@/lib/use-in-view";

import {
  ENDPOINT_PREVIEW_SIZE,
  mockBaseUrl,
  useEndpointsPreview,
  type ProjectSummary,
} from "./api";
import { ProjectFormDialog } from "./ProjectFormDialog";
import { iconKeyFor, METHOD_TEXT, PROJECT_ICONS, tintFor } from "./project-visuals";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A project as a folder: the tab carries its icon and mock URL, sheets with its first routes peek out
 * of it, and the front holds the name, description and mock URL. On hover the folder opens a
 * little and the sheets rise. The whole card opens the project; the copy button stays usable.
 */
export function ProjectCard({ project }: { project: ProjectSummary }) {
  const { t, i18n } = useTranslation();
  const { ref, inView } = useInView<HTMLElement>(0.1);
  const preview = useEndpointsPreview(project.id, inView && project.endpointCount > 0);
  const routes = preview.data?.content ?? [];
  const tint = tintFor(project);
  const ProjectIcon = PROJECT_ICONS[iconKeyFor(project)];
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  // Read once per card: "active" means touched in the last week.
  const [now] = useState(() => Date.now());
  const active = now - new Date(project.updatedAt).getTime() < WEEK_MS;

  return (
    <article ref={ref} className="group relative perspective-[900px]">
      {/* Back of the folder, with its tab. */}
      <div className="relative h-[132px]">
        {/* The tab: icon, mock URL and a copy button (above the card's stretched link). */}
        <span
          className={cn(
            "absolute top-0 left-0 z-20 flex h-7 max-w-[80%] min-w-32 items-center gap-2 rounded-t-[14px] pr-1 pl-3 font-mono text-[11px]",
            tint.folder,
            tint.text,
          )}
        >
          <ProjectIcon className="size-4 shrink-0" aria-hidden />
          <span className="truncate">/m/{project.publicId}</span>
          <CopyButton
            value={mockBaseUrl(project.publicId)}
            label={t("nav.copyMockUrl")}
            className="size-6 shrink-0 text-current hover:bg-surface/60"
          />
        </span>
        <span
          aria-hidden
          className={cn("absolute inset-x-0 top-7 bottom-0 rounded-tr-2xl", tint.folder)}
        />

        {/* Sheets peeking out, the top one listing the first routes. */}
        <span
          aria-hidden
          className="absolute inset-x-7 top-9 h-24 rotate-[-2deg] rounded-lg bg-surface/60 transition-transform duration-500 group-hover:-translate-y-1.5"
        />
        <span
          aria-hidden
          className="absolute inset-x-5 top-11 flex h-24 flex-col gap-1 rounded-lg bg-surface px-3.5 py-3 font-mono text-[11px] shadow-[0_2px_8px_rgb(0_0_0/0.06)] transition-transform duration-500 group-hover:-translate-y-3"
        >
          {project.endpointCount === 0 ? (
            <span className="text-fg-subtle">{t("projects.noEndpoints")}</span>
          ) : routes.length > 0 ? (
            routes.map((route) => (
              <span key={route.id} className="flex items-center gap-2.5">
                <span className={cn("w-11 shrink-0 font-semibold", METHOD_TEXT[route.method])}>
                  {route.method}
                </span>
                <span className="truncate text-fg">{route.pathTemplate}</span>
              </span>
            ))
          ) : (
            Array.from(
              { length: Math.min(project.endpointCount, ENDPOINT_PREVIEW_SIZE) },
              (_, index) => (
                <span key={index} className="flex items-center gap-2.5 py-0.5">
                  <span className="h-2.5 w-10 animate-pulse rounded bg-subtle" />
                  <span className="h-2.5 flex-1 animate-pulse rounded bg-subtle" />
                </span>
              ),
            )
          )}
        </span>
      </div>

      {/* Front of the folder; it tilts open on hover. */}
      <div className="relative -mt-5 flex origin-bottom flex-col gap-3 rounded-2xl bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.05),0_16px_36px_-10px_rgb(0_0_0/0.16)] transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:[transform:rotateX(-9deg)] dark:shadow-card">
        <header className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 truncate pt-0.5 font-semibold tracking-tight">
            {/* Stretched link: the whole card opens the project. */}
            <Link
              to={`/app/projects/${project.id}`}
              className="after:absolute after:-top-[132px] after:right-0 after:bottom-0 after:left-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-brand"
            >
              {project.name}
            </Link>
          </h2>
          {/* Above the stretched link, so it opens the menu instead of the project. */}
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("projects.card.actions", { name: project.name })}
              className="relative z-10 -mt-1 -mr-1.5 grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
            >
              <IconMore className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                icon={<IconArrowRight />}
                onSelect={() => void navigate(`/app/projects/${project.id}`)}
              >
                {t("projects.card.open")}
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<IconCopy />}
                onSelect={() => {
                  void navigator.clipboard
                    .writeText(mockBaseUrl(project.publicId))
                    .then(() => toast.success(t("projects.card.copied"), `/m/${project.publicId}`));
                }}
              >
                {t("projects.card.copyUrl")}
              </DropdownMenuItem>
              <DropdownMenuItem icon={<IconEdit />} onSelect={() => setEditing(true)}>
                {t("projects.card.edit")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                icon={<NavSettings />}
                onSelect={() => void navigate(`/app/projects/${project.id}/settings`)}
              >
                {t("projects.card.settings")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <p
          className={cn(
            "line-clamp-2 min-h-10 text-sm leading-5",
            project.description ? "text-fg-muted" : "text-fg-subtle italic",
          )}
        >
          {project.description ?? t("projects.noDescription")}
        </p>

        <footer className="flex items-center justify-between gap-3 border-t border-line pt-3 text-xs">
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-medium whitespace-nowrap",
              active ? "bg-success/12 text-success" : "bg-subtle text-fg-subtle",
            )}
          >
            <span className="size-1.5 rounded-full bg-current" aria-hidden />
            {active ? t("projects.card.active") : t("projects.card.idle")}
          </span>
          <span className="flex min-w-0 items-center gap-2 text-fg-subtle">
            <span className="shrink-0">
              {t("projects.endpoints", { count: project.endpointCount })}
            </span>
            <span className="truncate border-l border-line pl-2">
              {relativeTime(project.updatedAt, i18n.language)}
            </span>
          </span>
        </footer>
      </div>

      <Dialog open={editing} onOpenChange={setEditing}>
        {editing && <ProjectFormDialog project={project} onDone={() => setEditing(false)} />}
      </Dialog>
    </article>
  );
}
