import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams } from "react-router";

import {
  IconArrowLeft,
  IconDelete,
  IconDownload,
  IconEdit,
  IconMore,
  IconSave,
  IllustrationSearch,
  NavScenarios,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { HelpHint } from "@/components/ui/HelpHint";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import {
  SCENARIO_HEADER,
  toUpdate,
  useDeleteScenario,
  useScenario,
  useSetActiveScenario,
  useUpdateScenario,
  type Scenario,
  type ScenarioUpdate,
} from "./api";
import { RenameScenarioDialog } from "./ScenarioDialogs";
import { EndpointsSection, StreamsSection, WebhooksSection } from "./ScenarioOverrides";
import { AccessSection, DataSection, NetworkSection } from "./ScenarioSections";

const inRange = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;

/** Whether every number on the page is one the server accepts. */
function valid(draft: ScenarioUpdate) {
  const network = draft.network;
  const networkOk =
    !network ||
    (inRange(network.latencyMs, 0, 30_000) &&
      inRange(network.jitterMs, 0, 30_000) &&
      inRange(network.errorRate, 0, 100) &&
      inRange(network.timeoutRate, 0, 100) &&
      (network.rateLimitPerMinute === null || inRange(network.rateLimitPerMinute, 1, 10_000)));
  const streamsOk = draft.streams.every(
    (stream) =>
      inRange(stream.dropRate, 0, 100) &&
      inRange(stream.duplicateRate, 0, 100) &&
      inRange(stream.disorderRate, 0, 100),
  );
  const webhooksOk = draft.webhooks.every(
    (webhook) =>
      inRange(webhook.delayMs, 0, 300_000) &&
      inRange(webhook.duplicateRate, 0, 100) &&
      inRange(webhook.disorderRate, 0, 100),
  );
  return networkOk && streamsOk && webhooksOk;
}

/** The latest value of something, for listeners set up once. */
function useLatest<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

function ScenarioView({ scenario, projectId }: { scenario: Scenario; projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const update = useUpdateScenario(projectId);
  const setActive = useSetActiveScenario(projectId);
  const remove = useDeleteScenario(projectId);
  const [draft, setDraft] = useState<ScenarioUpdate>(() => toUpdate(scenario));
  const [dialog, setDialog] = useState<"rename" | "delete" | "export" | null>(null);
  const leavingRef = useRef(false);
  const listPath = `/app/projects/${projectId}/scenarios`;
  const dirty = JSON.stringify(draft) !== JSON.stringify(toUpdate(scenario));
  const saving = update.isPending;
  const header = `${SCENARIO_HEADER}: ${scenario.slug}`;

  const save = (then?: () => void) => {
    if (saving) return;
    if (!dirty) {
      then?.();
      return;
    }
    if (!valid(draft)) {
      toast.error(t("scenarios.detail.fix"));
      return;
    }
    update.mutate(
      { id: scenario.id, body: draft },
      {
        onSuccess: (saved) => {
          setDraft(toUpdate(saved));
          if (then) then();
          else toast.success(t("scenarios.toasts.saved"), saved.name);
        },
        onError: () => toast.error(t("scenarios.toasts.updateFailed"), scenario.name),
      },
    );
  };

  // Switching it on saves first, so what is on screen is what answers.
  const toggle = () =>
    save(() =>
      setActive.mutate(scenario.active ? null : scenario.id, {
        onSuccess: () =>
          scenario.active
            ? toast.success(t("scenarios.toasts.deactivated"), t("scenarios.toasts.realData"))
            : toast.success(t("scenarios.toasts.activated"), scenario.name),
        onError: () => toast.error(t("scenarios.toasts.toggleFailed"), scenario.name),
      }),
    );

  // Ctrl/Cmd + S saves, as in the other editors.
  const saveRef = useLatest(() => save());
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [saveRef]);

  // Leaving with unsaved changes asks first.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !saving && !leavingRef.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const sections = { draft, onChange: setDraft, projectId };

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <Link
            to={listPath}
            className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("nav.scenarios")}
          </Link>
          <span aria-hidden className="text-fg-subtle">
            /
          </span>
          <h1 className="inline-flex min-w-0 items-center gap-2 text-xl font-bold tracking-tight">
            <NavScenarios
              className={cn("size-5 shrink-0", scenario.active ? "text-success" : "text-fg-subtle")}
              aria-hidden
            />
            <span className="truncate">{scenario.name}</span>
          </h1>
          {scenario.active && (
            <span className="rounded-full bg-success/12 px-2 py-0.5 text-xs font-medium text-success">
              {t("scenarios.active")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggle}
            disabled={setActive.isPending || saving}
            className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-60"
          >
            {scenario.active
              ? t("scenarios.deactivate")
              : dirty
                ? t("scenarios.detail.saveAndActivate")
                : t("scenarios.activate")}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("scenarios.actions", { name: scenario.name })}
              className="grid size-10 place-items-center rounded-xl text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
            >
              <IconMore className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem icon={<IconEdit />} onSelect={() => setDialog("rename")}>
                {t("scenarios.rename")}
              </DropdownMenuItem>
              <DropdownMenuItem icon={<IconDownload />} onSelect={() => setDialog("export")}>
                {t("portability.menuExport")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                tone="danger"
                icon={<IconDelete />}
                onSelect={() => setDialog("delete")}
              >
                {t("scenarios.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
          {dirty && (
            <Tooltip content={t("editor.unsaved")} side="bottom">
              <output
                aria-live="polite"
                aria-label={t("editor.unsaved")}
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip needs focus to be read
                tabIndex={0}
                className="grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-warning/40"
              >
                <span className="size-2 rounded-full bg-warning" />
              </output>
            </Tooltip>
          )}
          {dirty && (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => setDraft(toUpdate(scenario))}
              className="rounded-xl"
            >
              {t("editor.discard")}
            </Button>
          )}
          <button
            type="button"
            onClick={() => save()}
            disabled={saving || !dirty}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconSave className="size-4" aria-hidden />
            {saving ? t("editor.saving") : t("editor.save")}
            <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px] max-sm:hidden">
              Ctrl S
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
        <span className="inline-flex h-9 min-w-0 items-center gap-1 rounded-lg bg-subtle/70 pr-1 pl-3 font-mono text-[13px]">
          <span className="truncate">
            {SCENARIO_HEADER}: <span className="text-brand-text">{scenario.slug}</span>
          </span>
          <CopyButton value={header} label={t("scenarios.copyHeader")} />
        </span>
        <HelpHint label={t("scenarios.detail.howLabel")}>{t("scenarios.detail.how")}</HelpHint>
      </div>

      <div className="flex flex-col gap-3">
        <DataSection {...sections} saved={scenario} />
        <NetworkSection {...sections} />
        <AccessSection {...sections} />
        <EndpointsSection {...sections} />
        <StreamsSection {...sections} />
        <WebhooksSection {...sections} />
      </div>

      <ExportDialog
        projectId={projectId}
        open={dialog === "export"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t("portability.export.title", { name: scenario.name })}
        items={[{ kind: "scenario", id: scenario.id }]}
      />

      <Dialog open={dialog === "rename"} onOpenChange={(open) => !open && setDialog(null)}>
        {dialog === "rename" && (
          <RenameScenarioDialog
            initial={{ name: scenario.name, slug: scenario.slug }}
            pending={saving}
            onSubmit={(values, onError) =>
              update.mutate(
                { id: scenario.id, body: { ...toUpdate(scenario), ...values } },
                {
                  onSuccess: (saved) => {
                    setDraft((current) => ({ ...current, name: saved.name, slug: saved.slug }));
                    setDialog(null);
                    toast.success(t("scenarios.toasts.updated"), saved.name);
                  },
                  onError: (error) => {
                    if (!onError(error))
                      toast.error(t("scenarios.toasts.updateFailed"), scenario.name);
                  },
                },
              )
            }
          />
        )}
      </Dialog>

      <Dialog open={dialog === "delete"} onOpenChange={(open) => !open && setDialog(null)}>
        <DialogContent
          title={t("scenarios.confirmDelete.title")}
          description={
            scenario.active
              ? t("scenarios.confirmDelete.active", { name: scenario.name })
              : t("scenarios.confirmDelete.description", { name: scenario.name })
          }
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialog(null)}>
                {t("common.cancel")}
              </Button>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() => {
                  leavingRef.current = true;
                  remove.mutate(scenario.id, {
                    onSuccess: () => {
                      toast.success(t("scenarios.toasts.deleted"), scenario.name);
                      void navigate(listPath);
                    },
                    onError: () => {
                      leavingRef.current = false;
                      toast.error(t("scenarios.toasts.deleteFailed"), scenario.name);
                    },
                  });
                }}
              >
                {t("scenarios.delete")}
              </Button>
            </>
          }
        />
      </Dialog>

      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <DialogContent
          title={t("resources.detail.leaveTitle")}
          description={t("resources.detail.leaveDescription")}
          footer={
            <>
              <Button variant="secondary" onClick={() => blocker.reset?.()}>
                {t("common.cancel")}
              </Button>
              <Button variant="danger" onClick={() => blocker.proceed?.()}>
                {t("resources.detail.leave")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}

/** A scenario's page: what it changes in each part of the project, and switching it on. */
export function ScenarioDetailPage() {
  const { t } = useTranslation();
  const { projectId = "", scenarioId = "" } = useParams();
  const scenario = useScenario(projectId, scenarioId);

  if (scenario.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-9 w-80 rounded-lg" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    );
  }
  if (scenario.isError && !(scenario.error instanceof ApiError && scenario.error.status === 404)) {
    return (
      <Alert tone="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {t("scenarios.detail.loadError")}
          <Button variant="secondary" size="sm" onClick={() => void scenario.refetch()}>
            {t("common.retry")}
          </Button>
        </span>
      </Alert>
    );
  }
  if (!scenario.data) {
    return (
      <EmptyState
        icon={IllustrationSearch}
        title={t("scenarios.detail.notFound")}
        action={
          <Link
            to={`/app/projects/${projectId}/scenarios`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("scenarios.detail.back")}
          </Link>
        }
      />
    );
  }
  return <ScenarioView key={scenario.data.id} scenario={scenario.data} projectId={projectId} />;
}
