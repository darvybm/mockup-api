import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import { IllustrationSearch } from "@/components/icons";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { mockBaseUrl } from "@/features/projects/api";

import { usePublicDocs } from "./api";
import { DocsDownloads } from "./DocsActions";
import { DocsView } from "./DocsView";

/** Shared docs, read-only and without signing in, at /docs/{publicId}. */
export function PublicDocsPage() {
  const { t } = useTranslation();
  const { publicId = "" } = useParams();
  const docs = usePublicDocs(publicId);
  const data = docs.data;

  return (
    <div className="min-h-dvh bg-canvas text-fg">
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md lg:px-8">
        <span className="min-w-0 flex-1 truncate font-semibold">{data?.project.name ?? ""}</span>
        <Link to="/" className="hidden text-sm text-fg-muted hover:text-fg sm:inline">
          {t("docs.public.madeWith")}
        </Link>
        <ThemeToggle />
      </header>
      <main className="mx-auto flex max-w-[90rem] flex-col gap-8 px-4 py-8 lg:px-8">
        {docs.isPending ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-64 rounded-xl" />
            <Skeleton className="h-72 rounded-xl" />
          </div>
        ) : !data ? (
          <EmptyState
            icon={IllustrationSearch}
            title={t("docs.public.notFoundTitle")}
            description={t("docs.public.notFoundDescription")}
          />
        ) : (
          <>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
                {data.project.name}
              </h1>
              <DocsDownloads docs={data} baseUrl={mockBaseUrl(data.project.publicId)} />
            </div>
            <DocsView docs={data} baseUrl={mockBaseUrl(data.project.publicId)} />
          </>
        )}
      </main>
    </div>
  );
}
