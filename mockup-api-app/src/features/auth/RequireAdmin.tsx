import { useTranslation } from "react-i18next";
import { Outlet } from "react-router";

import { IllustrationLock } from "@/components/icons";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

import { useCurrentUser } from "./api";

/** Renders the nested routes for administrators only; the server enforces the same rule. */
export function RequireAdmin() {
  const { t } = useTranslation();
  const user = useCurrentUser();

  if (user.role !== "ADMIN") {
    return (
      <Card>
        <EmptyState
          icon={IllustrationLock}
          tone="danger"
          title={t("forbidden.title")}
          description={t("forbidden.description")}
        />
      </Card>
    );
  }

  return <Outlet />;
}
