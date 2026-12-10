import { useTranslation } from "react-i18next";
import { useParams } from "react-router";

import { NavDocs } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { HelpHint } from "@/components/ui/HelpHint";
import { Skeleton } from "@/components/ui/Skeleton";
import { mockBaseUrl } from "@/features/projects/api";

import { useDocs } from "./api";
import { DocsDownloads, DocsShare } from "./DocsActions";
import { DocsView } from "./DocsView";

/** The project's API docs, with downloads of its specifications and a link to share them. */
export function DocsPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const docs = useDocs(projectId);
  const data = docs.data;
  const empty =
    data &&
    data.resources.length + data.endpoints.length + data.streams.length + data.webhooks.length ===
      0;
  const baseUrl = data ? mockBaseUrl(data.project.publicId) : "";

  return (
    <div className="flex flex-col gap-8">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <span className="flex items-center gap-2">
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("docs.title")}
            </h1>
            <HelpHint label={t("docs.title")}>{t("docs.help")}</HelpHint>
          </span>
          {data && !empty && (
            <div className="flex flex-wrap items-center gap-2">
              <DocsDownloads docs={data} baseUrl={baseUrl} />
              <DocsShare projectId={projectId} docs={data} />
            </div>
          )}
        </div>
      </div>

      {docs.isPending ? (
        <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <Skeleton className="hidden h-96 rounded-xl lg:block" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        </div>
      ) : docs.isError || !data ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("docs.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void docs.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : empty ? (
        <EmptyState
          icon={NavDocs}
          title={t("docs.empty.title")}
          description={t("docs.empty.description")}
        />
      ) : (
        <DocsView docs={data} baseUrl={baseUrl} />
      )}
    </div>
  );
}
