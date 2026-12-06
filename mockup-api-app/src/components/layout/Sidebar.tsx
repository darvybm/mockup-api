import type { ReactElement, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";

import BrandMark from "@/assets/brand/mark-currentcolor.svg?react";
import { Logo } from "@/components/brand/Logo";
import { IconCollapse, IconPlus } from "@/components/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip } from "@/components/ui/Tooltip";
import type { User } from "@/features/auth/api";
import { useProjects } from "@/features/projects/api";
import { ProjectBadge } from "@/features/projects/ProjectBadge";
import { cn } from "@/lib/cn";

import { GLOBAL_NAV, PROJECT_GROUPS, type NavItem } from "./navigation";
import { ProjectSwitcher } from "./ProjectSwitcher";
import { UserMenu } from "./UserMenu";

interface SidebarProps {
  user: User;
  /** Open project, if any; without one the sidebar lists the projects instead. */
  projectId: string | undefined;
  /** Called after following a link, so the mobile drawer can close. */
  onNavigate?: () => void;
  /** Icons only, with the names in tooltips (large screens). */
  collapsed?: boolean;
  /** Folds or unfolds the sidebar; without it the toggle is hidden (mobile drawer). */
  onToggleCollapsed?: () => void;
}

/**
 * A group of the navigation. Every group after the first is set apart by the same thin rule and
 * spacing; the mono label disappears when the sidebar is collapsed.
 */
function NavGroup({
  label,
  collapsed,
  action,
  children,
}: {
  label: string;
  collapsed: boolean;
  /** A small button beside the label, such as "new project". */
  action?: ReactElement;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5 border-line not-first:border-t not-first:pt-4">
      <div className={cn("flex items-center justify-between", collapsed && "sr-only")}>
        <h2 className="px-2.5 font-mono text-[10px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
          {label}
        </h2>
        {action}
      </div>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </section>
  );
}

/** How many projects the sidebar lists before "see all". */
const SIDEBAR_PROJECTS = 8;

/** The user's projects, most recently changed first, each one link with its folder tab. */
function ProjectList({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const projects = useProjects();
  const all = (projects.data?.content ?? []).toSorted((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
  const shown = all.slice(0, SIDEBAR_PROJECTS);

  return (
    <NavGroup
      label={t("nav.groups.projects")}
      collapsed={collapsed}
      action={
        <Link
          to="/app/projects?new=1"
          onClick={onNavigate}
          aria-label={t("projects.new")}
          title={t("projects.new")}
          className="grid size-6 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-brand"
        >
          <IconPlus className="size-3.5" aria-hidden />
        </Link>
      }
    >
      {projects.isPending
        ? Array.from({ length: 4 }, (_, index) => (
            <li key={index}>
              <Skeleton className="h-8 w-full" />
            </li>
          ))
        : shown.map((project) => (
            <li key={project.id}>
              <WithTooltip collapsed={collapsed} label={project.name}>
                <NavLink
                  to={`/app/projects/${project.id}`}
                  onClick={onNavigate}
                  className={cn(
                    "group flex items-center gap-3 rounded-lg py-1.5 text-sm text-fg-muted transition-colors duration-200 hover:bg-subtle/60 hover:text-fg",
                    collapsed ? "justify-center px-0" : "px-2",
                  )}
                >
                  <ProjectBadge project={project} size="sm" />
                  <span className={cn("flex-1 truncate", collapsed && "sr-only")}>
                    {project.name}
                  </span>
                </NavLink>
              </WithTooltip>
            </li>
          ))}
      {all.length > SIDEBAR_PROJECTS && !collapsed && (
        <li>
          <Link
            to="/app/projects"
            onClick={onNavigate}
            className="block rounded-lg px-2 py-1.5 text-xs text-fg-subtle transition-colors hover:text-brand-text"
          >
            {t("nav.seeAllProjects", { count: all.length })}
          </Link>
        </li>
      )}
    </NavGroup>
  );
}

/** In the collapsed sidebar, the item's name shows in a tooltip. */
function WithTooltip({
  collapsed,
  label,
  children,
}: {
  collapsed: boolean;
  label: string;
  children: ReactElement;
}) {
  // The wrapper takes the tooltip's trigger props, so NavLink keeps its state-based classes.
  return collapsed ? (
    <Tooltip content={label} side="right">
      <span className="block">{children}</span>
    </Tooltip>
  ) : (
    children
  );
}

export function Sidebar({
  user,
  projectId,
  onNavigate,
  collapsed = false,
  onToggleCollapsed,
}: SidebarProps) {
  const { t } = useTranslation();
  const globalItems = GLOBAL_NAV.filter(
    (item) => item.labelKey !== "nav.account" && (!item.adminOnly || user.role === "ADMIN"),
  );

  return (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-line",
          collapsed ? "justify-center" : "justify-between pr-3 pl-5",
        )}
      >
        <Link to="/app/projects" onClick={onNavigate} aria-label={t("common.appName")}>
          {collapsed ? (
            <BrandMark className="h-6 w-auto text-fg dark:text-brand" aria-hidden />
          ) : (
            <Logo accent="dark" className="h-6" />
          )}
        </Link>
        {onToggleCollapsed && !collapsed && (
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={t("nav.collapse")}
            title={t("nav.collapse")}
            className="grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
          >
            <IconCollapse className="size-[18px]" aria-hidden />
          </button>
        )}
      </div>

      <nav
        aria-label={t("nav.main")}
        className={cn(
          "scrollbar-none flex flex-1 flex-col gap-4 overflow-y-auto mask-[linear-gradient(transparent,#000_16px,#000_calc(100%-28px),transparent)] py-4",
          collapsed ? "px-2.5" : "px-3",
        )}
      >
        {projectId ? (
          <>
            <ProjectSwitcher projectId={projectId} compact={collapsed} />
            {PROJECT_GROUPS.map((group) => (
              <NavGroup key={group.labelKey} label={t(group.labelKey)} collapsed={collapsed}>
                {group.items.map((item) => (
                  <li key={item.labelKey}>
                    <SidebarLink
                      item={item}
                      to={`/app/projects/${projectId}${item.to ? `/${item.to}` : ""}`}
                      onNavigate={onNavigate}
                      collapsed={collapsed}
                    />
                  </li>
                ))}
              </NavGroup>
            ))}
          </>
        ) : (
          // Without an open project, the sidebar lists the projects to jump into one.
          <ProjectList collapsed={collapsed} onNavigate={onNavigate} />
        )}

        <NavGroup label={t("nav.groups.general")} collapsed={collapsed}>
          {globalItems.map((item) => (
            <li key={item.to}>
              <SidebarLink
                item={item}
                to={`/app/${item.to}`}
                onNavigate={onNavigate}
                collapsed={collapsed}
              />
            </li>
          ))}
        </NavGroup>
      </nav>

      <div className={cn("flex flex-col gap-1 border-t border-line", collapsed ? "p-2.5" : "p-3")}>
        {onToggleCollapsed && collapsed && (
          <Tooltip content={t("nav.expand")} side="right">
            <button
              type="button"
              onClick={onToggleCollapsed}
              aria-label={t("nav.expand")}
              className="grid h-9 w-full place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconCollapse className="size-[18px] rotate-180" aria-hidden />
            </button>
          </Tooltip>
        )}
        <UserMenu user={user} compact={collapsed} />
      </div>
    </div>
  );
}

function SidebarLink({
  item,
  to,
  onNavigate,
  collapsed,
}: {
  item: NavItem;
  to: string;
  onNavigate?: (() => void) | undefined;
  collapsed: boolean;
}) {
  const { t } = useTranslation();
  const Icon = item.icon;
  const label = t(item.labelKey);

  return (
    <WithTooltip collapsed={collapsed} label={label}>
      <NavLink
        to={to}
        end={item.end ?? false}
        onClick={onNavigate}
        className={({ isActive }) =>
          cn(
            "group relative flex items-center gap-3 rounded-lg py-1.5 text-sm transition-colors duration-200",
            collapsed ? "justify-center px-0" : "px-2.5",
            isActive
              ? "bg-subtle font-medium text-fg"
              : "text-fg-muted hover:bg-subtle/60 hover:text-fg",
          )
        }
      >
        {({ isActive }) => (
          <>
            <Icon
              className={cn(
                "size-[18px] shrink-0 transition-colors",
                isActive ? "text-brand" : "text-fg-subtle group-hover:text-fg-muted",
              )}
              aria-hidden
            />
            <span className={cn("flex-1 truncate", collapsed && "sr-only")}>{label}</span>
            {item.upcoming && !isActive && (
              <span
                title={t("landing.inDevelopment")}
                className={cn(
                  "size-1.5 shrink-0 rounded-full border border-fg-subtle/70",
                  collapsed && "absolute top-1.5 right-2",
                )}
              >
                <span className="sr-only">{t("landing.inDevelopment")}</span>
              </span>
            )}
            {isActive && !collapsed && (
              <span aria-hidden className="inline-flex gap-[3px]">
                <span className="size-1 rounded-full bg-brand" />
                <span className="size-1 rounded-full bg-brand/70" />
                <span className="size-1 rounded-full bg-brand/40" />
              </span>
            )}
          </>
        )}
      </NavLink>
    </WithTooltip>
  );
}
