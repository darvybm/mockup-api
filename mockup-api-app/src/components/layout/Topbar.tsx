import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Link, useMatches } from "react-router";

import { IconChevronRight, IconMenu, IconSearch } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { Kbd } from "@/components/ui/Kbd";
import { useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { isPageHandle } from "./navigation";
import { ThemeToggle } from "./ThemeToggle";

interface Crumb {
  label: string;
  to?: string;
}

interface TopbarProps {
  projectId: string | undefined;
  onOpenMenu: () => void;
}

export function Topbar({ projectId, onOpenMenu }: TopbarProps) {
  const { t } = useTranslation();
  const matches = useMatches();
  const project = useProject(projectId);
  // Host part of the mock URL, as clients will call it (without the scheme).
  const mockHost = window.location.host;

  const pageHandle = matches.toReversed().find((match) => isPageHandle(match.handle))?.handle;
  const crumbs: Crumb[] = [];
  if (projectId) {
    crumbs.push({ label: t("nav.projects"), to: "/app/projects" });
    crumbs.push({ label: project.data?.name ?? "…", to: `/app/projects/${projectId}` });
  }
  if (isPageHandle(pageHandle) && !(projectId && pageHandle.titleKey === "nav.overview")) {
    crumbs.push({ label: t(pageHandle.titleKey) });
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md lg:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label={t("common.openMenu")}
        className="-ml-1.5 rounded-md p-1.5 text-fg-muted hover:bg-subtle hover:text-fg lg:hidden"
      >
        <IconMenu className="size-5" />
      </button>

      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex items-center gap-1.5 text-sm">
          {crumbs.map((crumb, index) => (
            <Fragment key={crumb.to ?? "current"}>
              {index > 0 && (
                <IconChevronRight
                  className="hidden size-3.5 shrink-0 text-fg-subtle sm:block"
                  aria-hidden
                />
              )}
              {/* On small screens only the current page shows. */}
              <li className={cn("min-w-0", index < crumbs.length - 1 && "hidden sm:block")}>
                {crumb.to && index < crumbs.length - 1 ? (
                  <Link to={crumb.to} className="block truncate text-fg-muted hover:text-fg">
                    {crumb.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="block truncate font-medium text-fg">
                    {crumb.label}
                  </span>
                )}
              </li>
            </Fragment>
          ))}
        </ol>
      </nav>

      {project.data && (
        <span className="hidden h-10 items-center gap-1 rounded-xl border border-line bg-surface pr-1 pl-3.5 font-mono text-sm text-fg-muted sm:inline-flex">
          <span>
            {mockHost}/m/<span className="text-brand-text">{project.data.publicId}</span>
          </span>
          <CopyButton
            value={`${window.location.origin}/m/${project.data.publicId}`}
            label={t("nav.copyMockUrl")}
            className="size-8"
          />
        </span>
      )}

      {/* Command palette entry point; the palette itself comes with the console screens. */}
      <button
        type="button"
        className="hidden h-10 w-80 items-center gap-2.5 rounded-xl border border-line bg-surface pr-2 pl-3.5 text-sm text-fg-subtle transition-colors hover:border-line-strong hover:text-fg-muted md:flex"
      >
        <IconSearch className="size-[18px]" aria-hidden />
        <span className="flex-1 text-left">{t("common.search")}</span>
        <Kbd>Ctrl K</Kbd>
      </button>

      <ThemeToggle className="size-10" />
    </header>
  );
}
