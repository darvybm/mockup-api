import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";

import { IconLink, IconPlus, IllustrationDatabase, IllustrationSearch } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { METHOD_SOFT } from "@/features/endpoints/endpoint-styles";
import { useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { useResources, type ResourceSummary } from "./api";
import { NewResourceDialog } from "./NewResourceDialog";
import { methodsOf } from "./resource-fields";
import { RESOURCE_ICONS, resourceIconKeyFor } from "./resource-visuals";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * One resource: its name and base path, how many fields and records, the routes it gets and the
 * other resources it is related to.
 */
function ResourceCard({
  resource,
  projectId,
  nameOf,
}: {
  resource: ResourceSummary;
  projectId: string;
  /** Name of a sibling resource by its base path. */
  nameOf: (basePath: string) => string;
}) {
  const { t } = useTranslation();
  const Icon = RESOURCE_ICONS[resourceIconKeyFor(resource)];
  return (
    <Link
      to={`/app/projects/${projectId}/resources/${resource.id}`}
      className="flex items-start gap-4 rounded-2xl bg-surface px-5 py-4 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover"
    >
      <Icon className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-[15px] font-semibold text-fg">{resource.name}</span>
          <span className="font-mono text-sm text-fg-muted">{resource.basePath}</span>
        </span>
        <span className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted tabular-nums">
            <span>{t("resources.fields", { count: resource.fieldCount })}</span>
            <span>{t("resources.records", { count: resource.recordCount })}</span>
            {resource.relatedPaths.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <IconLink className="size-4 text-fg-subtle" aria-hidden />
                <span className="sr-only">{t("resources.related")}</span>
                {resource.relatedPaths.map(nameOf).join(", ")}
              </span>
            )}
          </span>
          <span aria-label={t("resources.routes")} className="flex flex-wrap gap-1.5">
            {methodsOf(resource.operations).map((method) => (
              <span
                key={method}
                className={cn(
                  "rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                  METHOD_SOFT[method],
                )}
              >
                {method}
              </span>
            ))}
          </span>
        </span>
      </span>
    </Link>
  );
}

/** A project's resources: data collections that answer a full CRUD under their base path. */
export function ResourcesPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);
  const resources = useResources(projectId);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const search = normalize(useDeferredValue(query).trim());
  // The "new resource" dialog lives in the URL (?new=1), like the endpoints one.
  const creating = params.get("new") === "1";
  const setCreating = (open: boolean) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (open) next.set("new", "1");
        else next.delete("new");
        return next;
      },
      { replace: true },
    );

  const all = resources.data ?? [];
  const visible = all
    .filter((resource) => normalize(`${resource.name} ${resource.basePath}`).includes(search))
    .toSorted((a, b) => a.name.localeCompare(b.name, "es"));

  const newButton = (
    <button
      type="button"
      onClick={() => setCreating(true)}
      className="group/new inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
    >
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("resources.new")}
    </button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-6 -top-6 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
              <span aria-hidden className="inline-flex gap-[3px]">
                <span className="size-1 rounded-full bg-brand" />
                <span className="size-1 rounded-full bg-brand/70" />
                <span className="size-1 rounded-full bg-brand/40" />
              </span>
              {project.data?.name ?? "…"}
            </span>
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("nav.resources")}
            </h1>
          </div>
          {all.length > 0 && newButton}
        </div>
      </div>

      {resources.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : resources.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("resources.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void resources.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={IllustrationDatabase}
          title={t("resources.empty.title")}
          description={t("resources.empty.description")}
          action={newButton}
        />
      ) : (
        <>
          <SearchInput
            value={query}
            onChange={setQuery}
            label={t("resources.search")}
            className="sm:w-80"
          />
          {visible.length === 0 ? (
            <EmptyState icon={IllustrationSearch} title={t("resources.noResults")} />
          ) : (
            <ul className="flex flex-col gap-2">
              {visible.map((resource) => (
                <li key={resource.id}>
                  <ResourceCard
                    resource={resource}
                    projectId={projectId}
                    nameOf={(path) =>
                      all.find((candidate) => candidate.basePath === path)?.name ?? path
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <NewResourceDialog projectId={projectId} />}
      </Dialog>
    </div>
  );
}
