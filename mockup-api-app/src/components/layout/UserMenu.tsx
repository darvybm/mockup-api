import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconLogout, IconSelector, NavAccount } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { useLogout, type User } from "@/features/auth/api";
import { LOGIN_PATH } from "@/features/auth/redirect";
import { cn } from "@/lib/cn";

import { ThemeSwitch } from "./ThemeSwitch";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

/** Signed-in user card at the bottom of the sidebar, with account, theme and sign-out. */
export function UserMenu({ user, compact = false }: { user: User; compact?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const logout = useLogout();

  const signOut = () => {
    logout.mutate(undefined, {
      onSettled: () => void navigate(LOGIN_PATH, { replace: true }),
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={compact ? user.name : undefined}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg py-2 text-left transition-colors hover:bg-subtle",
          compact ? "justify-center px-0" : "px-2",
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-fg text-xs font-semibold text-canvas">
          {initials(user.name)}
        </span>
        {!compact && (
          <>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{user.name}</span>
              <span className="truncate text-xs text-fg-subtle">@{user.username}</span>
            </span>
            <IconSelector className="size-4 shrink-0 text-fg-subtle" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={compact ? "right" : "top"}
        align={compact ? "end" : "start"}
        className="w-64"
      >
        <DropdownMenuLabel className="flex items-center justify-between gap-3">
          <span>{t("theme.label")}</span>
          <ThemeSwitch />
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem icon={<NavAccount />} onSelect={() => void navigate("/app/account")}>
          {t("nav.account")}
        </DropdownMenuItem>
        <DropdownMenuItem icon={<IconLogout />} onSelect={signOut} disabled={logout.isPending}>
          {t("auth.logout")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
