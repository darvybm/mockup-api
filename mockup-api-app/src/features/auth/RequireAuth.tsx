import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation } from "react-router";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { FullPageLoader } from "@/components/ui/Loader";

import { useSession } from "./api";
import { loginPathFor } from "./redirect";

/** Renders the nested routes only when there is a session; otherwise sends the user to sign in. */
export function RequireAuth() {
  const { t } = useTranslation();
  const location = useLocation();
  const session = useSession();

  if (session.isPending) {
    return <FullPageLoader label={t("common.loading")} />;
  }

  if (session.isError) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-4 px-6">
        <Alert tone="danger">{t("errors.sessionCheck")}</Alert>
        <Button variant="secondary" onClick={() => void session.refetch()}>
          {t("common.retry")}
        </Button>
      </div>
    );
  }

  if (session.data === null) {
    const here = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={loginPathFor(here)} replace />;
  }

  return <Outlet />;
}
