import { useTranslation } from "react-i18next";

import { PageHeader } from "@/components/layout/PageHeader";
import { useCurrentUser } from "@/features/auth/api";

/** Provisional page; the projects list is designed next. */
export function ProjectsPage() {
  const { t } = useTranslation();
  const user = useCurrentUser();

  return (
    <PageHeader
      title={t("projects.title")}
      description={`${t("projects.welcome", { name: user.name })} ${t("projects.placeholder")}`}
    />
  );
}
