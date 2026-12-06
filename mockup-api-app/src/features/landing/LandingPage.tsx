import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { Logo } from "@/components/brand/Logo";
import { buttonClasses } from "@/components/ui/button-classes";

/** Provisional landing page; the full design comes in the design phase. */
export function LandingPage() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-6">
      <header className="flex h-16 items-center justify-between">
        <Logo className="h-7" />
        <Link to="/login" className={buttonClasses("ghost", "sm")}>
          {t("landing.signIn")}
        </Link>
      </header>

      <main className="flex flex-1 flex-col justify-center py-16">
        <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("landing.tagline")}
        </h1>
        <p className="mt-5 max-w-xl text-lg text-fg-muted">{t("landing.description")}</p>
        <div className="mt-8">
          <Link to="/app" className={buttonClasses("primary", "md")}>
            {t("landing.openConsole")}
          </Link>
        </div>
      </main>
    </div>
  );
}
