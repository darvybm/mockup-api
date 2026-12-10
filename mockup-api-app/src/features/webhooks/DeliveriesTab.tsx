import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconRefresh, IllustrationRocket, IllustrationSearch } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar } from "@/components/ui/FilterBar";
import { FilterPills } from "@/components/ui/FilterPills";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { statusColor } from "@/features/inspector/inspector-format";
import { cn } from "@/lib/cn";
import { prettyBody } from "@/lib/pretty-json";

import {
  useRedeliver,
  useWebhookDeliveries,
  useWebhookDelivery,
  type WebhookDeliveryAttempt,
  type WebhookDeliveryOutcome,
} from "./api";
import { durationLabel } from "./webhook-delivery";

type Filter = WebhookDeliveryOutcome | "ALL";
type Side = "request" | "response";

const FILTERS: readonly Filter[] = ["ALL", "OK", "FAILED", "RETRYING"];
const OUTCOME_DOT: Record<WebhookDeliveryOutcome, string> = {
  OK: "bg-success",
  FAILED: "bg-danger",
  RETRYING: "bg-warning",
};
const OUTCOME_TEXT: Record<WebhookDeliveryOutcome, string> = {
  OK: "text-success",
  FAILED: "text-danger",
  RETRYING: "text-warning",
};

const isJson = (body: string) => {
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
};

/** When something happened: the time today, or the day and time before. */
function useMoment() {
  const { i18n } = useTranslation();
  return (iso: string) => {
    const date = new Date(iso);
    const today = date.toDateString() === new Date().toDateString();
    return date.toLocaleString(
      i18n.language,
      today
        ? { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }
        : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false },
    );
  };
}

/** What the app answered: its status code, or that it did not answer in time. */
function StatusCode({ code }: { code: number | null }) {
  const { t } = useTranslation();
  return code === null ? (
    <span className="font-mono text-xs font-semibold text-danger">{t("webhooks.timeout")}</span>
  ) : (
    <span className={cn("font-mono text-xs font-semibold tabular-nums", statusColor(code))}>
      {code}
    </span>
  );
}

/** Small marks of how an attempt went out: by hand, or touched by chaos. */
function Marks({ attempt }: { attempt: WebhookDeliveryAttempt }) {
  const { t } = useTranslation();
  return (
    <>
      {attempt.manual && (
        <span className="rounded-md bg-subtle px-1.5 py-0.5 text-[11px] font-medium text-fg-muted">
          {t("webhooks.deliveries.manual")}
        </span>
      )}
      {attempt.chaos && (
        <span className="rounded-md bg-warning/10 px-1.5 py-0.5 text-[11px] font-medium text-warning">
          {t(`webhooks.deliveries.chaos.${attempt.chaos}`)}
        </span>
      )}
    </>
  );
}

/** One event as a card: how it ended, what it was, what the app answered and when. */
function EventCard({
  event,
  active,
  onSelect,
}: {
  event: WebhookDeliveryAttempt;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const moment = useMoment();
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={cn(
        "flex w-full items-center gap-4 rounded-xl border bg-surface px-4 py-3 text-left shadow-card transition-colors",
        active ? "border-brand" : "border-line hover:border-line-strong",
      )}
    >
      <span
        aria-label={t(`webhooks.deliveries.outcomes.${event.outcome}`)}
        className={cn("size-2 shrink-0 rounded-full", OUTCOME_DOT[event.outcome])}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-3">
        <span className="truncate font-mono text-sm text-fg">{event.eventType}</span>
        <span className="truncate font-mono text-xs text-fg-subtle">{event.eventId}</span>
      </span>
      <span className="hidden shrink-0 items-center gap-1.5 md:flex">
        <Marks attempt={event} />
      </span>
      {event.attempt > 1 && (
        <span className="hidden shrink-0 text-xs text-fg-muted tabular-nums sm:block">
          {t("webhooks.deliveries.attempts", { count: event.attempt })}
        </span>
      )}
      <span className="w-14 shrink-0 text-right">
        {event.outcome === "RETRYING" ? (
          <span className="text-xs font-medium text-warning">
            {t("webhooks.deliveries.outcomes.RETRYING")}
          </span>
        ) : (
          <StatusCode code={event.statusCode} />
        )}
      </span>
      <span className="hidden w-16 shrink-0 text-right text-xs text-fg-muted tabular-nums lg:block">
        {event.durationMs} ms
      </span>
      <span className="w-[4.5rem] shrink-0 text-right text-xs text-fg-subtle tabular-nums">
        {moment(event.at)}
      </span>
    </button>
  );
}

function Headers({ headers }: { headers: Record<string, string> }) {
  const entries = Object.entries(headers);
  return (
    <dl className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-4 gap-y-1.5 font-mono text-[13px] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] sm:gap-x-5">
      {entries.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="truncate text-fg-muted">{name}</dt>
          <dd className="break-all text-fg">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Body({ body, label }: { body: string; label: string }) {
  const json = isJson(body);
  return (
    <CodeViewer
      value={json ? prettyBody(body) : body}
      language={json ? "json" : "text"}
      label={label}
      maxHeight="28rem"
      wrap
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {children}
    </section>
  );
}

/**
 * An event's deliveries in the side panel: its attempts as a line to pick from, what the chosen
 * one sent and got back, and a button to send the event again.
 */
function EventDetail({
  projectId,
  webhookId,
  deliveryId,
  timeoutMs,
}: {
  projectId: string;
  webhookId: string;
  deliveryId: string;
  timeoutMs: number;
}) {
  const { t } = useTranslation();
  const moment = useMoment();
  const [chosen, setChosen] = useState<string | null>(null);
  const [side, setSide] = useState<Side>("request");
  const latest = useWebhookDelivery(projectId, webhookId, deliveryId);
  const attempts = latest.data?.attempts ?? [];
  const last = attempts.at(-1);
  const shownId = chosen ?? last?.id ?? deliveryId;
  const shown = useWebhookDelivery(projectId, webhookId, shownId);
  const redeliver = useRedeliver(projectId, webhookId);
  const attempt = shown.data;

  if (latest.isPending || !latest.data) {
    return (
      <div className="flex flex-col gap-3 p-5">
        <Skeleton className="h-6 w-2/3 rounded-lg" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  const event = latest.data;
  const outcome = last?.outcome ?? event.outcome;

  return (
    <div className="flex flex-col gap-6 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="truncate font-mono text-base font-semibold text-fg">{event.eventType}</p>
          <p className="flex items-center gap-1 font-mono text-xs text-fg-muted">
            {event.eventId}
            <CopyButton value={event.eventId} label={t("webhooks.deliveries.copyId")} />
          </p>
          <p className={cn("flex items-center gap-2 text-sm font-medium", OUTCOME_TEXT[outcome])}>
            <span className={cn("size-2 rounded-full", OUTCOME_DOT[outcome])} />
            {t(`webhooks.deliveries.outcomes.${outcome}`)}
            {event.nextAttemptAt && (
              <span className="font-normal text-fg-muted">
                {t("webhooks.deliveries.nextAt", { time: moment(event.nextAttemptAt) })}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          disabled={redeliver.isPending}
          onClick={() =>
            redeliver.mutate(deliveryId, {
              onSuccess: (sent) => {
                setChosen(sent.id);
                if (sent.outcome === "OK") {
                  toast.success(t("webhooks.detail.sent", { code: sent.statusCode ?? "" }));
                } else {
                  toast.error(
                    t("webhooks.detail.sentFailed", {
                      code: sent.statusCode ?? t("webhooks.timeout"),
                    }),
                  );
                }
                void latest.refetch();
              },
              onError: () => toast.error(t("webhooks.detail.sendError")),
            })
          }
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle disabled:opacity-60"
        >
          <IconRefresh className="size-4 text-fg-muted" aria-hidden />
          {t("webhooks.deliveries.redeliver")}
        </button>
      </div>

      <Section title={t("webhooks.deliveries.attemptsTitle", { count: attempts.length })}>
        <ol className="flex flex-col">
          {attempts.map((item, index) => {
            const selected = item.id === shownId;
            const wait =
              index > 0
                ? (Date.parse(item.at) - Date.parse(attempts[index - 1]?.at ?? item.at)) / 1000
                : null;
            return (
              <li key={item.id} className="relative flex flex-col">
                {index > 0 && (
                  <span className="flex items-center gap-2 py-1 pl-[13px] text-[11px] text-fg-subtle tabular-nums">
                    <span className="h-4 w-px bg-line-strong" />
                    {wait !== null &&
                      wait > 0 &&
                      t("webhooks.deliveries.after", { time: durationLabel(wait) })}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setChosen(item.id)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                    selected
                      ? "border-brand bg-brand-soft/30"
                      : "border-line hover:border-line-strong",
                  )}
                >
                  <span className={cn("size-2 shrink-0 rounded-full", OUTCOME_DOT[item.outcome])} />
                  <span className="text-sm font-medium text-fg tabular-nums">
                    {t("webhooks.deliveries.attempt", { number: item.attempt })}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Marks attempt={item} />
                  </span>
                  <span className="ml-auto flex items-center gap-3">
                    <StatusCode code={item.statusCode} />
                    <span className="hidden w-14 text-right text-xs text-fg-muted tabular-nums sm:block">
                      {item.durationMs} ms
                    </span>
                    <span className="w-[4.5rem] text-right text-xs text-fg-subtle tabular-nums">
                      {moment(item.at)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Section>

      <div className="flex flex-col gap-4">
        <div className="w-fit">
          <SegmentedControl
            legend={t("webhooks.deliveries.side")}
            name="webhook-delivery-side"
            value={side}
            onChange={setSide}
            options={[
              { value: "request", label: t("webhooks.deliveries.request") },
              { value: "response", label: t("webhooks.deliveries.response") },
            ]}
          />
        </div>
        {!attempt ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : side === "request" ? (
          <>
            <p className="flex min-w-0 gap-2 font-mono text-sm">
              <span className="font-semibold text-brand-text">{attempt.request.method}</span>
              <span className="truncate text-fg">{attempt.request.url}</span>
            </p>
            <Section title={t("webhooks.deliveries.headers")}>
              <Headers headers={attempt.request.headers} />
            </Section>
            <Section title={t("webhooks.deliveries.body")}>
              <Body body={attempt.request.body} label={t("webhooks.deliveries.requestBody")} />
            </Section>
          </>
        ) : attempt.response ? (
          <>
            <p className="flex items-center gap-3 text-sm text-fg-muted">
              <StatusCode code={attempt.statusCode} />
              <span className="tabular-nums">{attempt.durationMs} ms</span>
            </p>
            <Section title={t("webhooks.deliveries.headers")}>
              <Headers headers={attempt.response.headers} />
            </Section>
            <Section title={t("webhooks.deliveries.body")}>
              <Body body={attempt.response.body} label={t("webhooks.deliveries.responseBody")} />
            </Section>
          </>
        ) : (
          <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-fg-muted">
            {t("webhooks.deliveries.noAnswer", { seconds: Math.round(timeoutMs / 1000) })}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Every event the webhook sent, newest first, one card each with how it ended; a click opens its
 * attempts and what was sent and answered.
 */
export function DeliveriesTab({
  projectId,
  webhookId,
  timeoutMs,
  sendAction,
}: {
  projectId: string;
  webhookId: string;
  timeoutMs: number;
  /** The button that sends an event now, for the empty list. */
  sendAction: ReactNode;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [selected, setSelected] = useState<string | null>(null);
  const deliveries = useWebhookDeliveries(projectId, webhookId, {
    page,
    size,
    outcome: filter === "ALL" ? null : filter,
    q: q.trim(),
  });
  const data = deliveries.data;
  const outcomes = data?.outcomes ?? { OK: 0, FAILED: 0, RETRYING: 0 };
  const total = outcomes.OK + outcomes.FAILED + outcomes.RETRYING;

  if (deliveries.isPending) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-xl" />
        ))}
      </div>
    );
  }
  if (total === 0 && q.trim() === "") {
    return (
      <EmptyState
        icon={IllustrationRocket}
        title={t("webhooks.deliveries.emptyTitle")}
        description={t("webhooks.deliveries.emptyDescription")}
        action={sendAction}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterBar
        filters={
          <FilterPills
            legend={t("webhooks.deliveries.filter")}
            name="webhook-deliveries-outcome"
            value={filter}
            onChange={(next) => {
              setFilter(next);
              setPage(0);
            }}
            options={FILTERS.map((option) => ({
              value: option,
              label:
                option === "ALL"
                  ? t("webhooks.deliveries.all")
                  : t(`webhooks.deliveries.filters.${option}`),
              dot: option === "ALL" ? undefined : OUTCOME_DOT[option],
              count: option === "ALL" ? total : outcomes[option],
            }))}
          />
        }
      >
        <SearchInput
          value={q}
          onChange={(value) => {
            setQ(value);
            setPage(0);
          }}
          label={t("webhooks.deliveries.search")}
          className="min-w-0 flex-1 md:w-64 md:flex-none"
        />
      </FilterBar>

      {data && data.content.length > 0 ? (
        <>
          <ul className="flex flex-col gap-2">
            {data.content.map((event) => (
              <li key={event.id}>
                <EventCard
                  event={event}
                  active={event.id === selected}
                  onSelect={() => setSelected(event.id)}
                />
              </li>
            ))}
          </ul>
          <Pagination
            page={page}
            size={size}
            total={data.totalElements}
            onPageChange={setPage}
            onSizeChange={(next) => {
              setSize(next);
              setPage(0);
            }}
          />
        </>
      ) : (
        <EmptyState icon={IllustrationSearch} title={t("webhooks.deliveries.noMatches")} />
      )}

      <DialogPrimitive.Root
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/60 data-[state=open]:animate-fade-in" />
          <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[640px] flex-col overflow-y-auto border-l border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-slide-in-right">
            <div className="flex items-center justify-between border-b border-line px-5 py-3">
              <DialogPrimitive.Title className="text-base font-semibold">
                {t("webhooks.deliveries.detail")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {t("webhooks.deliveries.detail")}
              </DialogPrimitive.Description>
              <DialogPrimitive.Close
                aria-label={t("common.close")}
                className="grid size-8 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
              >
                <IconClose className="size-4" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            {selected && (
              <EventDetail
                key={selected}
                projectId={projectId}
                webhookId={webhookId}
                deliveryId={selected}
                timeoutMs={timeoutMs}
              />
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}
