import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";

import {
  IconArrowLeft,
  IconDownload,
  IconMore,
  IconPause,
  IconPlay,
  IconPulse,
  IconSave,
  IconSend,
  IllustrationSearch,
  NavWebhooks,
  TabBehavior,
  TabBody,
  TabChaos,
  TabSettings,
} from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { ScenarioNotice } from "@/features/scenarios/ScenarioNotice";

import {
  useDeleteWebhook,
  useSendWebhook,
  useSetWebhookStatus,
  useUpdateWebhook,
  useWebhook,
  webhookKeys,
  type WebhookDetail,
  type WebhookSchema,
} from "./api";
import { ChaosTab } from "./ChaosTab";
import { ContentTab } from "./ContentTab";
import { DeliveriesTab } from "./DeliveriesTab";
import { DeliveryTab } from "./DeliveryTab";
import { SettingsTab } from "./SettingsTab";
import { chaosProblems } from "./webhook-chaos";
import { contentProblems } from "./webhook-content";
import { deliveryProblems } from "./webhook-delivery";
import { deliveriesOf, settingsProblems, triggerLabel } from "./webhook-format";
import { defaultEventType } from "./webhook-trigger";

const TABS = ["deliveries", "content", "delivery", "chaos", "settings"] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS = {
  deliveries: IconPulse,
  content: TabBody,
  delivery: TabBehavior,
  chaos: TabChaos,
  settings: TabSettings,
};

const NUMBER = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });
const pick = (value: string | null): Tab => TABS.find((tab) => tab === value) ?? "deliveries";

/** What the tabs edit, as saved. */
const schemaOf = (webhook: WebhookDetail): WebhookSchema => ({
  name: webhook.name,
  icon: webhook.icon,
  url: webhook.url,
  trigger: webhook.trigger,
  content: webhook.content,
  delivery: webhook.delivery,
  signature: webhook.signature,
  chaos: webhook.chaos,
});

/** Brings the first field to fix into view, once the tab shows it marked. */
const focusProblem = () =>
  requestAnimationFrame(() =>
    document
      .querySelector<HTMLElement>('main [aria-invalid="true"], main [data-invalid]')
      ?.scrollIntoView({ block: "center", behavior: "smooth" }),
  );

/** The latest value of something, for listeners set up once. */
function useLatest<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** Pauses or resumes the webhook from its header. */
function PauseButton({ webhook, projectId }: { webhook: WebhookDetail; projectId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setStatus = useSetWebhookStatus(projectId);
  const active = webhook.status === "ACTIVE";
  return (
    <button
      type="button"
      onClick={() =>
        setStatus.mutate(
          { id: webhook.id, status: active ? "PAUSED" : "ACTIVE" },
          {
            onSuccess: (saved) => {
              queryClient.setQueryData<WebhookDetail>(
                webhookKeys.detail(projectId, webhook.id),
                (current) => (current ? { ...current, status: saved.status } : current),
              );
              if (active) toast.info(t("webhooks.pausedToast", { name: webhook.name }));
              else toast.success(t("webhooks.resumedToast", { name: webhook.name }));
            },
            onError: () => toast.error(t("webhooks.statusError")),
          },
        )
      }
      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle"
    >
      {active ? (
        <IconPause className="size-[18px] text-fg-muted" aria-hidden />
      ) : (
        <IconPlay className="size-[18px] text-fg-muted" aria-hidden />
      )}
      <span className="max-sm:sr-only">
        {t(active ? "webhooks.detail.pause" : "webhooks.detail.resume")}
      </span>
    </button>
  );
}

/** Sends an event now, whatever the trigger: the quickest way to see what the app gets. */
function SendButton({
  webhook,
  projectId,
  onSent,
}: {
  webhook: WebhookDetail;
  projectId: string;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const send = useSendWebhook(projectId, webhook.id);
  return (
    <button
      type="button"
      disabled={send.isPending}
      onClick={() =>
        send.mutate(undefined, {
          onSuccess: (attempt) => {
            if (attempt.outcome === "OK") {
              toast.success(t("webhooks.detail.sent", { code: attempt.statusCode ?? "" }));
            } else {
              toast.error(
                t("webhooks.detail.sentFailed", {
                  code: attempt.statusCode ?? t("webhooks.timeout"),
                }),
              );
            }
            onSent();
          },
          onError: () => toast.error(t("webhooks.detail.sendError")),
        })
      }
      className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-60"
    >
      <IconSend className="size-[18px] text-fg-muted" aria-hidden />
      <span className="max-sm:sr-only">{t("webhooks.detail.send")}</span>
    </button>
  );
}

/** A webhook's page: its header with the address and actions, and its tabs. */
function WebhookView({ webhook, projectId }: { webhook: WebhookDetail; projectId: string }) {
  const { t } = useTranslation();
  const update = useUpdateWebhook(projectId, webhook.id);
  const [schema, setSchema] = useState<WebhookSchema>(() => schemaOf(webhook));
  const resources = useResources(projectId).data;
  const streams = useStreams(projectId).data;
  const listPath = `/app/projects/${projectId}/webhooks`;
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const remove = useDeleteWebhook(projectId, webhook.id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [leaving] = useState(() => ({ current: false }));
  // A deleted webhook is forgotten once its page is gone: earlier, the page would fetch it again.
  useEffect(
    () => () => {
      if (leaving.current) {
        queryClient.removeQueries({ queryKey: webhookKeys.detail(projectId, webhook.id) });
      }
    },
    [leaving, queryClient, projectId, webhook.id],
  );
  const dirty = JSON.stringify(schema) !== JSON.stringify(schemaOf(webhook));
  const saving = update.isPending;

  const [params, setParams] = useSearchParams();
  const tab = pick(params.get("tab"));
  const showTab = (next: Tab) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "deliveries") updated.delete("tab");
        else updated.set("tab", next);
        return updated;
      },
      { replace: true },
    );

  const [tried, setTried] = useState(false);
  const save = () => {
    if (!dirty || saving) return;
    if (settingsProblems(schema).length > 0) {
      setTried(true);
      showTab("settings");
      toast.error(t("webhooks.settings.fix"));
      focusProblem();
      return;
    }
    if (contentProblems(schema.content).length > 0) {
      setTried(true);
      showTab("content");
      toast.error(t("webhooks.content.errors.fix"));
      focusProblem();
      return;
    }
    if (deliveryProblems(schema.delivery, schema.signature).length > 0) {
      setTried(true);
      showTab("delivery");
      toast.error(t("webhooks.delivery.errors.fix"));
      focusProblem();
      return;
    }
    if (chaosProblems(schema.chaos).size > 0) {
      setTried(true);
      showTab("chaos");
      toast.error(t("webhooks.chaos.fix"));
      focusProblem();
      return;
    }
    update.mutate(schema, {
      onSuccess: (saved) => {
        setSchema(schemaOf(saved));
        toast.success(t("webhooks.detail.saved"), saved.name);
      },
    });
  };

  // Ctrl/Cmd + S saves, as in the other editors.
  const saveRef = useLatest(save);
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
      dirty && !saving && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const error = update.error;
  const generalError =
    error instanceof ApiError
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;
  const Icon = isIconKey(webhook.icon) ? ICONS[webhook.icon] : NavWebhooks;
  const { trigger } = webhook;
  const names = {
    resource:
      trigger.kind === "RESOURCE"
        ? resources?.find((candidate) => candidate.basePath === trigger.resourcePath)?.name
        : undefined,
    stream:
      trigger.kind === "STREAM" && streams
        ? (streams.find((candidate) => candidate.id === trigger.streamId)?.name ?? null)
        : undefined,
  };
  const { rate } = deliveriesOf(webhook);

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-end justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to={listPath}
            className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("nav.webhooks")}
          </Link>
          <span aria-hidden className="text-fg-subtle">
            /
          </span>
          <h1 className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
            <Icon className="size-5 text-fg-subtle" aria-hidden />
            {webhook.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PauseButton webhook={webhook} projectId={projectId} />
          <SendButton
            webhook={webhook}
            projectId={projectId}
            onSent={() => showTab("deliveries")}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("common.moreActions")}
              className="grid size-10 place-items-center rounded-xl text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
            >
              <IconMore className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem icon={<IconDownload />} onSelect={() => setExporting(true)}>
                {t("portability.menuExport")}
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
              onClick={() => setSchema(schemaOf(webhook))}
              className="rounded-xl"
            >
              {t("editor.discard")}
            </Button>
          )}
          <button
            type="button"
            onClick={save}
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

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-muted tabular-nums">
        <span className="flex min-w-0 items-center gap-2 font-mono">
          <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-fg">
            {webhook.delivery.method}
          </span>
          <span className="truncate">{webhook.url}</span>
          <CopyButton value={webhook.url} label={t("webhooks.detail.copyUrl")} />
        </span>
        <span>{triggerLabel(webhook.trigger, names, t)}</span>
        {rate !== null && (
          <span className={cn(rate < 90 && "text-danger")}>
            {t("webhooks.detail.rate", { value: NUMBER.format(rate) })}
          </span>
        )}
        <span>{t("webhooks.today", { value: NUMBER.format(webhook.deliveriesToday) })}</span>
      </div>

      <ScenarioNotice projectId={projectId} module="webhooks" webhookId={webhook.id} />

      {generalError && <Alert tone="danger">{generalError}</Alert>}

      <div
        role="tablist"
        className="scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
      >
        {TABS.map((option) => {
          const TabIcon = TAB_ICONS[option];
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={tab === option}
              onClick={() => showTab(option)}
              className={cn(
                "relative flex h-10 shrink-0 items-center gap-1.5 px-3 text-sm transition-colors",
                tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              <TabIcon className="size-4" aria-hidden />
              {t(`webhooks.detail.tabs.${option}`)}
              {tab === option && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />
              )}
            </button>
          );
        })}
      </div>

      {tab === "deliveries" ? (
        <DeliveriesTab
          projectId={projectId}
          webhookId={webhook.id}
          timeoutMs={webhook.delivery.timeoutMs}
          sendAction={<SendButton webhook={webhook} projectId={projectId} onSent={() => {}} />}
        />
      ) : tab === "content" ? (
        <ContentTab
          content={schema.content}
          onChange={(content) => setSchema((current) => ({ ...current, content }))}
          trigger={schema.trigger}
          projectId={projectId}
          request={{ url: schema.url, method: schema.delivery.method, signature: schema.signature }}
          showErrors={tried}
        />
      ) : tab === "delivery" ? (
        <DeliveryTab
          delivery={schema.delivery}
          signature={schema.signature}
          onDelivery={(delivery) => setSchema((current) => ({ ...current, delivery }))}
          onSignature={(signature) => setSchema((current) => ({ ...current, signature }))}
          onRotated={(secret) =>
            setSchema((current) => ({ ...current, signature: { ...current.signature, secret } }))
          }
          projectId={projectId}
          webhookId={webhook.id}
          showErrors={tried}
        />
      ) : tab === "chaos" ? (
        <ChaosTab
          chaos={schema.chaos}
          onChange={(chaos) => setSchema((current) => ({ ...current, chaos }))}
          eventType={schema.content.eventType}
          showErrors={tried}
        />
      ) : (
        <SettingsTab
          webhook={webhook}
          schema={schema}
          onChange={(patch) => setSchema((current) => ({ ...current, ...patch }))}
          onTrigger={(next) =>
            setSchema((current) => ({
              ...current,
              trigger: next,
              // An event still called as its trigger named it follows the new trigger.
              content:
                current.content.eventType === defaultEventType(current.trigger)
                  ? { ...current.content, eventType: defaultEventType(next) }
                  : current.content,
            }))
          }
          projectId={projectId}
          showErrors={tried}
          onDelete={() => setConfirming(true)}
        />
      )}

      <ExportDialog
        projectId={projectId}
        open={exporting}
        onOpenChange={setExporting}
        title={t("portability.export.title", { name: webhook.name })}
        items={[{ kind: "webhook", id: webhook.id }]}
      />

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("webhooks.settings.deleteTitle", { name: webhook.name })}
          description={t("webhooks.settings.deleteDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => {
                      leaving.current = true;
                      toast.success(t("webhooks.settings.deleted"), webhook.name);
                      void navigate(listPath);
                    },
                    onError: () => toast.error(t("webhooks.settings.deleteError")),
                  })
                }
              >
                {t("webhooks.settings.delete")}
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

/** A webhook's page: its header, deliveries and the tabs that set it up. */
export function WebhookDetailPage() {
  const { t } = useTranslation();
  const { projectId = "", webhookId = "" } = useParams();
  const webhook = useWebhook(projectId, webhookId);

  if (webhook.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-10 w-80 rounded-lg" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  if (webhook.isError && !(webhook.error instanceof ApiError && webhook.error.status === 404)) {
    return (
      <Alert tone="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {t("webhooks.detail.loadError")}
          <Button variant="secondary" size="sm" onClick={() => void webhook.refetch()}>
            {t("common.retry")}
          </Button>
        </span>
      </Alert>
    );
  }
  if (!webhook.data) {
    return (
      <EmptyState
        icon={IllustrationSearch}
        title={t("webhooks.detail.notFoundTitle")}
        description={t("webhooks.detail.notFoundDescription")}
        action={
          <Link
            to={`/app/projects/${projectId}/webhooks`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("webhooks.detail.backToList")}
          </Link>
        }
      />
    );
  }
  return <WebhookView key={webhook.data.id} webhook={webhook.data} projectId={projectId} />;
}
