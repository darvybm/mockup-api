import { useTranslation } from "react-i18next";
import { useMatches } from "react-router";

import { IllustrationRocket } from "@/components/icons";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

import { isPageHandle } from "./navigation";
import { PageHeader } from "./PageHeader";

/** Temporary page for routes whose screen is built in the design phase. */
export function PagePlaceholder() {
  const { t } = useTranslation();
  const handle = useMatches().at(-1)?.handle;

  return (
    <>
      <PageHeader title={isPageHandle(handle) ? t(handle.titleKey) : t("placeholder.title")} />
      <Card>
        <EmptyState
          icon={IllustrationRocket}
          title={t("placeholder.title")}
          description={t("placeholder.description")}
        />
      </Card>
    </>
  );
}
