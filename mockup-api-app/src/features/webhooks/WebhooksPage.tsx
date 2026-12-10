import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { IconPlus, IllustrationSearch, NavWebhooks } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { FilterPills } from "@/components/ui/FilterPills";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";
import { ImportButton } from "@/features/portability/ImportButton";
import { ScenarioNotice } from "@/features/scenarios/ScenarioNotice";

import { useWebhooks, type WebhookSummary } from "./api";
import { NewWebhookDialog } from "./NewWebhookDialog";
import { WebhookTile } from "./WebhookTile";

type StatusFilter = "all" | "active" | "paused";

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** A project's webhooks: requests sent to the app being built when something happens. */
export function WebhooksPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  // The "new webhook" dialog lives in the URL (?new=1), like the streams one.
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
  const navigate = useNavigate();
  const webhooks = useWebhooks(projectId);
  const resources = useResources(projectId);
  const streams = useStreams(projectId);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const search = normalize(useDeferredValue(query).trim());

  const all = webhooks.data ?? [];
  const activeCount = all.filter((webhook) => webhook.status === "ACTIVE").length;
  const visible = all
    .filter(
      (webhook) => status === "all" || (status === "active") === (webhook.status === "ACTIVE"),
    )
    .filter((webhook) => normalize(`${webhook.name} ${webhook.url}`).includes(search))
    .toSorted((a, b) => a.name.localeCompare(b.name, "es"));
  const namesOf = (webhook: WebhookSummary) => {
    const { trigger } = webhook;
    if (trigger.kind === "RESOURCE") {
      return {
        resource: resources.data?.find((candidate) => candidate.basePath === trigger.resourcePath)
          ?.name,
      };
    }
    if (trigger.kind === "STREAM") {
      return {
        stream: streams.data
          ? (streams.data.find((candidate) => candidate.id === trigger.streamId)?.name ?? null)
          : undefined,
      };
    }
    return {};
  };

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
      {t("webhooks.new")}
    </button>
  );

  const toolbar = (
    <FilterBar
      filters={
        <FilterPills
          legend={t("webhooks.filter.legend")}
          name="webhook-status"
          value={status}
          onChange={setStatus}
          options={[
            { value: "all", label: t("webhooks.filter.all"), count: all.length },
            {
              value: "active",
              label: t("webhooks.filter.active"),
              dot: "bg-success",
              count: activeCount,
            },
            {
              value: "paused",
              label: t("webhooks.filter.paused"),
              dot: "bg-fg-subtle",
              count: all.length - activeCount,
            },
          ]}
        />
      }
    >
      <SearchInput
        value={query}
        onChange={setQuery}
        label={t("webhooks.search")}
        className="min-w-0 flex-1 md:w-64 md:flex-none"
      />
    </FilterBar>
  );

  const list =
    visible.length === 0 ? (
      <EmptyState icon={IllustrationSearch} title={t("webhooks.noResults")} />
    ) : (
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {visible.map((webhook) => (
          <li key={webhook.id}>
            <WebhookTile webhook={webhook} projectId={projectId} names={namesOf(webhook)} />
          </li>
        ))}
      </ul>
    );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
            {t("nav.webhooks")}
          </h1>
          <div className="flex items-center gap-2">
            <ImportButton projectId={projectId} />
            {all.length > 0 && newButton}
          </div>
        </div>
      </div>

      <ScenarioNotice projectId={projectId} module="webhooks" />

      {webhooks.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      ) : webhooks.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("webhooks.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void webhooks.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={NavWebhooks}
          title={t("webhooks.empty.title")}
          description={t("webhooks.empty.description")}
          action={newButton}
        />
      ) : (
        <>
          {toolbar}
          {list}
        </>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && (
          <NewWebhookDialog
            projectId={projectId}
            // A new webhook opens where it is set up: what it sends.
            onCreated={(webhook) =>
              void navigate(`/app/projects/${projectId}/webhooks/${webhook.id}?tab=content`)
            }
          />
        )}
      </Dialog>
    </div>
  );
}
