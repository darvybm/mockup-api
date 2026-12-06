import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { buttonClasses } from "@/components/ui/button-classes";

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-6">
      <p className="font-mono text-sm text-brand-text">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">{t("notFound.title")}</h1>
      <p className="text-fg-muted">{t("notFound.description")}</p>
      <Link to="/" className={buttonClasses("secondary", "md", "mt-2")}>
        {t("common.backHome")}
      </Link>
    </main>
  );
}
