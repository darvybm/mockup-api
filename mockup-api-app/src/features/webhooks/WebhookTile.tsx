import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  IconBolt,
  IconClock,
  IconPause,
  IconPlay,
  NavResources,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";

import { useSetWebhookStatus, type WebhookSummary } from "./api";
import { deliveriesOf, shortUrl, triggerLabel } from "./webhook-format";

const NUMBER = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });

const TRIGGER_ICONS = {
  RESOURCE: NavResources,
  STREAM: NavStreams,
  SCHEDULE: IconClock,
  MANUAL: IconBolt,
} as const;

/** Pauses a webhook or resumes it: paused, nothing is sent. */
function PauseButton({ webhook, projectId }: { webhook: WebhookSummary; projectId: string }) {
  const { t } = useTranslation();
  const setStatus = useSetWebhookStatus(projectId);
  const active = webhook.status === "ACTIVE";
  const label = t(active ? "webhooks.pause" : "webhooks.resume", { name: webhook.name });
  return (
    <button
      type="button"
      onClick={() =>
        setStatus.mutate(
          { id: webhook.id, status: active ? "PAUSED" : "ACTIVE" },
          {
            onSuccess: () =>
              active
                ? toast.info(t("webhooks.pausedToast", { name: webhook.name }))
                : toast.success(t("webhooks.resumedToast", { name: webhook.name })),
            onError: () => toast.error(t("webhooks.statusError")),
          },
        )
      }
      aria-label={label}
      title={label}
      className="relative z-10 grid size-9 shrink-0 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:border-line-strong hover:bg-subtle hover:text-fg"
    >
      {active ? (
        <IconPause className="size-[18px]" aria-hidden />
      ) : (
        <IconPlay className="size-[18px]" aria-hidden />
      )}
    </button>
  );
}

/** A day of deliveries, an hour a bar: answered in color, failed in red on top. */
function DeliveryBars({ webhook, muted }: { webhook: WebhookSummary; muted: boolean }) {
  const { t } = useTranslation();
  const max = Math.max(...webhook.recent.map((bucket) => bucket.ok + bucket.failed), 1);
  return (
    <figure className="flex h-14 items-end gap-[3px]">
      <figcaption className="sr-only">{t("webhooks.chart")}</figcaption>
      {webhook.recent.map((bucket) => {
        const total = bucket.ok + bucket.failed;
        return (
          <span
            key={bucket.at}
            title={t("webhooks.bucket", {
              time: new Date(bucket.at).toLocaleTimeString("es", {
                hour: "2-digit",
                minute: "2-digit",
              }),
              ok: bucket.ok,
              failed: bucket.failed,
            })}
            style={{ height: `${Math.max(6, (total / max) * 100)}%` }}
            className="flex flex-1 flex-col-reverse overflow-hidden rounded-[3px] bg-line"
          >
            {total > 0 && (
              <>
                <span
                  style={{ height: `${(bucket.ok / total) * 100}%` }}
                  className={muted ? "bg-fg-subtle/50" : "bg-brand/70"}
                />
                <span
                  style={{ height: `${(bucket.failed / total) * 100}%` }}
                  className={muted ? "bg-fg-subtle" : "bg-danger"}
                />
              </>
            )}
          </span>
        );
      })}
    </figure>
  );
}

/** What the app answered last time, and when. */
function LastDelivery({ webhook }: { webhook: WebhookSummary }) {
  const { t, i18n } = useTranslation();
  const last = webhook.lastDelivery;
  if (!last) return <span>{t("webhooks.neverSent")}</span>;
  const ok = last.statusCode !== null && last.statusCode >= 200 && last.statusCode < 300;
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={cn(
          "rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold",
          ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
        )}
      >
        {last.statusCode ?? t("webhooks.timeout")}
      </span>
      {relativeTime(last.at, i18n.language)}
    </span>
  );
}

/**
 * A webhook as a card: where it goes and when, how many of its deliveries arrived in the last
 * day, an hour a bar, and what the app answered last.
 */
export function WebhookTile({
  webhook,
  projectId,
  names,
}: {
  webhook: WebhookSummary;
  projectId: string;
  /** The resource or stream its trigger names, when it names one. */
  names: { resource?: string; stream?: string | null };
}) {
  const { t } = useTranslation();
  const active = webhook.status === "ACTIVE";
  const Icon = isIconKey(webhook.icon) ? ICONS[webhook.icon] : NavWebhooks;
  const TriggerIcon = TRIGGER_ICONS[webhook.trigger.kind];
  const { rate, total } = deliveriesOf(webhook);
  const low = rate !== null && rate < 90;

  return (
    <div className="relative flex h-full flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card transition-shadow has-[a[data-tile]:hover]:shadow-card-hover">
      <div className="flex items-start gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-fg-subtle" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <Link
            data-tile
            to={`/app/projects/${projectId}/webhooks/${webhook.id}`}
            className="truncate text-[15px] font-semibold text-fg after:absolute after:inset-0 after:rounded-2xl"
          >
            {webhook.name}
          </Link>
          <span className="truncate font-mono text-sm text-fg-muted" title={webhook.url}>
            {shortUrl(webhook.url)}
          </span>
        </span>
        <PauseButton webhook={webhook} projectId={projectId} />
      </div>

      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <TriggerIcon className="size-4 shrink-0 text-fg-subtle" aria-hidden />
        <span className="truncate">{triggerLabel(webhook.trigger, names, t)}</span>
      </p>

      <div className="flex flex-col gap-1">
        {rate === null ? (
          <span className="text-[32px] leading-none font-semibold tracking-tight text-fg-subtle">
            {t("webhooks.noDeliveries")}
          </span>
        ) : (
          <span className="flex items-baseline gap-1">
            <span
              className={cn(
                "text-[32px] leading-none font-semibold tracking-tight tabular-nums",
                !active ? "text-fg-subtle" : low ? "text-danger" : "text-fg",
              )}
            >
              {NUMBER.format(rate)}
            </span>
            <span className="text-sm text-fg-subtle">%</span>
          </span>
        )}
        <span className="text-xs text-fg-subtle">
          {total === 0
            ? t("webhooks.last24h")
            : t("webhooks.delivered", { count: total, value: NUMBER.format(total) })}
        </span>
      </div>

      <DeliveryBars webhook={webhook} muted={!active} />

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm text-fg-muted tabular-nums">
        {!active && <span>{t("webhooks.paused")}</span>}
        <LastDelivery webhook={webhook} />
        <span>{t("webhooks.today", { value: NUMBER.format(webhook.deliveriesToday) })}</span>
      </div>
    </div>
  );
}
