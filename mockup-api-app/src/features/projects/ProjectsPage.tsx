import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { useLogout, useSession } from "@/features/auth/api";
import { LOGIN_PATH } from "@/features/auth/redirect";

/** Provisional page shown after signing in; the projects list comes in the design phase. */
export function ProjectsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: user } = useSession();
  const logout = useLogout();

  const signOut = () => {
    logout.mutate(undefined, {
      onSettled: () => void navigate(LOGIN_PATH, { replace: true }),
    });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-6">
      <header className="flex h-16 items-center justify-between border-b border-line">
        <Logo className="h-6" />
        <Button variant="secondary" size="sm" onClick={signOut} disabled={logout.isPending}>
          {t("auth.logout")}
        </Button>
      </header>

      <main className="py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{t("projects.title")}</h1>
        <p className="mt-2 text-fg-muted">
          {t("projects.welcome", { name: user?.name ?? user?.username ?? "" })}{" "}
          {t("projects.placeholder")}
        </p>
      </main>
    </div>
  );
}
