import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";

import { IconPlus, IllustrationSearch, NavStreams } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterPills } from "@/components/ui/FilterPills";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { useProject } from "@/features/projects/api";
import { useResources } from "@/features/resources/api";

import { useStreams, type StreamSummary } from "./api";
import { NewStreamDialog } from "./NewStreamDialog";
import { StreamTile } from "./StreamTile";

type StatusFilter = "all" | "running" | "paused";
type ResourceRef = { id: string; name: string } | undefined;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** A project's data streams: events sent without pause, for pipelines and live dashboards. */
export function StreamsPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);
  const [params, setParams] = useSearchParams();
  // The "new stream" dialog lives in the URL (?new=1), like the resources one.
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
  const streams = useStreams(projectId);
  const resources = useResources(projectId);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const search = normalize(useDeferredValue(query).trim());

  const all = streams.data ?? [];
  const runningCount = all.filter((stream) => stream.status === "RUNNING").length;
  const visible = all
    .filter(
      (stream) => status === "all" || (status === "running") === (stream.status === "RUNNING"),
    )
    .filter((stream) => normalize(`${stream.name} ${stream.path}`).includes(search))
    .toSorted((a, b) => a.name.localeCompare(b.name, "es"));
  const resourceOf = (stream: StreamSummary): ResourceRef =>
    stream.resourcePath
      ? resources.data?.find((candidate) => candidate.basePath === stream.resourcePath)
      : undefined;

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
      {t("streams.new")}
    </button>
  );

  const toolbar = (
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <SearchInput
        value={query}
        onChange={setQuery}
        label={t("streams.search")}
        className="sm:w-80"
      />
      <FilterPills
        legend={t("streams.filter.legend")}
        name="stream-status"
        value={status}
        onChange={setStatus}
        options={[
          { value: "all", label: t("streams.filter.all"), count: all.length },
          {
            value: "running",
            label: t("streams.filter.running"),
            dot: "bg-success",
            count: runningCount,
          },
          {
            value: "paused",
            label: t("streams.filter.paused"),
            dot: "bg-fg-subtle",
            count: all.length - runningCount,
          },
        ]}
      />
    </div>
  );

  const list =
    visible.length === 0 ? (
      <EmptyState icon={IllustrationSearch} title={t("streams.noResults")} />
    ) : (
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((stream) => (
          <li key={stream.id}>
            <StreamTile stream={stream} projectId={projectId} resource={resourceOf(stream)} />
          </li>
        ))}
      </ul>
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
              {t("nav.streams")}
            </h1>
          </div>
          {all.length > 0 && newButton}
        </div>
      </div>

      {streams.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : streams.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("streams.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void streams.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={NavStreams}
          title={t("streams.empty.title")}
          description={t("streams.empty.description")}
          action={newButton}
        />
      ) : (
        <>
          {toolbar}
          {list}
        </>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <NewStreamDialog projectId={projectId} onCreated={() => setCreating(false)} />}
      </Dialog>
    </div>
  );
}
