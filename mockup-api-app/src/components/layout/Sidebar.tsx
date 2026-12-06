import { useTranslation } from "react-i18next";
import { Link, NavLink } from "react-router";

import { Logo } from "@/components/brand/Logo";
import type { User } from "@/features/auth/api";
import { cn } from "@/lib/cn";

import { GLOBAL_NAV, PROJECT_GROUPS, type NavItem } from "./navigation";
import { ProjectSwitcher } from "./ProjectSwitcher";
import { UserMenu } from "./UserMenu";

interface SidebarProps {
  user: User;
  /** Open project, if any; its sections appear grouped above the global navigation. */
  projectId: string | undefined;
  /** Called after following a link, so the mobile drawer can close. */
  onNavigate?: () => void;
}

/** Mono group label with the brand's three dots, as in the landing's section labels. */
function GroupLabel({ children }: { children: string }) {
  return (
    <h2 className="px-2.5 pb-1.5 font-mono text-[10px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
      {children}
    </h2>
  );
}

export function Sidebar({ user, projectId, onNavigate }: SidebarProps) {
  const { t } = useTranslation();
  const globalItems = GLOBAL_NAV.filter(
    (item) => item.labelKey !== "nav.account" && (!item.adminOnly || user.role === "ADMIN"),
  );

  return (
    <div className="flex h-full flex-col">
      <Link
        to="/app/projects"
        onClick={onNavigate}
        className="flex h-14 shrink-0 items-center border-b border-line px-5"
      >
        <Logo className="h-6" />
      </Link>

      <nav
        aria-label={t("nav.main")}
        className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4"
      >
        {projectId && (
          <>
            <ProjectSwitcher projectId={projectId} />
            {PROJECT_GROUPS.map((group) => (
              <section key={group.labelKey}>
                <GroupLabel>{t(group.labelKey)}</GroupLabel>
                <ul className="flex flex-col gap-0.5">
                  {group.items.map((item) => (
                    <li key={item.labelKey}>
                      <SidebarLink
                        item={item}
                        to={`/app/projects/${projectId}${item.to ? `/${item.to}` : ""}`}
                        onNavigate={onNavigate}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}

        <section className={cn(projectId && "mt-auto")}>
          <GroupLabel>{t("nav.groups.general")}</GroupLabel>
          <ul className="flex flex-col gap-0.5">
            {globalItems.map((item) => (
              <li key={item.to}>
                <SidebarLink item={item} to={`/app/${item.to}`} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </section>
      </nav>

      <div className="border-t border-line p-3">
        <UserMenu user={user} />
      </div>
    </div>
  );
}

function SidebarLink({
  item,
  to,
  onNavigate,
}: {
  item: NavItem;
  to: string;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const Icon = item.icon;

  return (
    <NavLink
      to={to}
      end={item.end ?? false}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          "group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition-colors duration-200",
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
          <span className="flex-1 truncate">{t(item.labelKey)}</span>
          {item.upcoming && !isActive && (
            <span
              title={t("landing.inDevelopment")}
              className="size-1.5 shrink-0 rounded-full border border-fg-subtle/70"
            >
              <span className="sr-only">{t("landing.inDevelopment")}</span>
            </span>
          )}
          {isActive && (
            <span aria-hidden className="inline-flex gap-[3px]">
              <span className="size-1 rounded-full bg-brand" />
              <span className="size-1 rounded-full bg-brand/70" />
              <span className="size-1 rounded-full bg-brand/40" />
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}
