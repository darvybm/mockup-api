import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconClose } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/cn";

import { useStreamClient, type StreamClient, type StreamClientDetail } from "./api";
import { AGENT_ICONS, describeAgent, lasted } from "./client-agent";
import { brief, clock, NUMBER } from "./stream-format";
import { useNow } from "./stream-live";

/** Fields shown on a line of the recent events. */
const LINE_FIELDS = 4;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** What a WebSocket client asked for: some sources and types, or all of them. */
function Subscription({ subscription }: { subscription: StreamClientDetail["subscription"] }) {
  const { t } = useTranslation();
  if (!subscription) return null;
  const rows = [
    {
      label: t("streams.connection.client.sources"),
      values: subscription.sources,
      all: t("streams.connection.client.all"),
    },
    {
      label: t("streams.connection.client.types"),
      values: subscription.types,
      all: t("streams.connection.client.allTypes"),
    },
  ];
  return (
    <Section title={t("streams.connection.client.subscription")}>
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
        {rows.map((row) => (
          <div key={row.label} className="contents">
            <dt className="text-fg-muted">{row.label}</dt>
            <dd className="flex flex-wrap gap-1.5">
              {row.values.length === 0 ? (
                <span>{row.all}</span>
              ) : (
                row.values.map((value) => (
                  <span
                    key={value}
                    className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-xs text-fg"
                  >
                    {value}
                  </span>
                ))
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/** What happened to the connection, newest first, on a thin line. */
function History({ history }: { history: StreamClientDetail["history"] }) {
  const { t } = useTranslation();
  return (
    <Section title={t("streams.connection.client.history")}>
      <ol className="flex flex-col">
        {history.map((entry, index) => (
          <li key={`${entry.at}-${entry.kind}`} className="relative flex gap-3 pb-3 last:pb-0">
            {index < history.length - 1 && (
              <span aria-hidden className="absolute top-3 bottom-0 left-[3px] w-px bg-line" />
            )}
            <span
              aria-hidden
              className={cn(
                "mt-1.5 size-[7px] shrink-0 rounded-full",
                entry.kind === "DROPPED" ? "bg-danger" : "bg-fg-subtle",
              )}
            />
            <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className={cn(entry.kind === "DROPPED" && "text-danger")}>
                  {t(`streams.connection.client.kinds.${entry.kind}`)}
                </span>
                {entry.chaos && (
                  <span className="text-fg-muted">
                    {" "}
                    {t("streams.connection.client.byChaos", {
                      chaos: t(`streams.chaos.kinds.${entry.chaos}.label`).toLowerCase(),
                    })}
                  </span>
                )}
              </span>
              <span className="shrink-0 font-mono text-xs text-fg-subtle tabular-nums">
                {clock(new Date(entry.at))}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** The last events it received, as the feed shows them; one opens in full when picked. */
function Recent({
  recent,
  typeField,
}: {
  recent: StreamClientDetail["recent"];
  /** The field that names each event's type, when the stream sends more than one. */
  typeField: string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Section title={t("streams.connection.client.recent")}>
      <div data-theme="dark" className="overflow-hidden rounded-xl bg-canvas text-fg">
        {recent.length === 0 ? (
          <p className="px-4 py-3 font-mono text-[11px] text-fg-subtle">
            {t("streams.connection.client.noRecent")}
          </p>
        ) : (
          <ol className="flex flex-col p-2 font-mono text-[11px]">
            {recent.map((entry, index) => (
              <li key={entry.at}>
                <button
                  type="button"
                  onClick={() => setOpen(open === index ? null : index)}
                  aria-expanded={open === index}
                  className={cn(
                    "flex w-full items-baseline gap-3 rounded-md px-2 py-1 text-left whitespace-nowrap transition-colors hover:bg-subtle",
                    open === index && "bg-subtle",
                  )}
                >
                  <span className="shrink-0 text-fg-subtle tabular-nums">
                    {clock(new Date(entry.at))}
                  </span>
                  {typeField !== null && typeof entry.event[typeField] === "string" && (
                    <span className="shrink-0 font-semibold text-fg">{entry.event[typeField]}</span>
                  )}
                  <span className="flex min-w-0 gap-3 overflow-hidden text-fg-muted">
                    {Object.entries(entry.event)
                      .filter(([name]) => name !== typeField)
                      .slice(0, LINE_FIELDS)
                      .map(([name, value]) => (
                        <span key={name} className="shrink-0">
                          <span className="text-fg-subtle">{name}</span>{" "}
                          <span className="text-fg">{brief(value)}</span>
                        </span>
                      ))}
                  </span>
                </button>
                {open === index && (
                  <pre className="px-4 pt-1 pb-3 leading-relaxed whitespace-pre-wrap text-fg">
                    {JSON.stringify(entry.event, null, 2)}
                  </pre>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Section>
  );
}

/**
 * One client in a side panel: the program and address, how long it has been connected and what
 * it has received, what it subscribed to, what happened to its connection and its last events,
 * with a way to drop it.
 */
export function ClientDrawer({
  projectId,
  streamId,
  typeField,
  client,
  onClose,
  onDisconnect,
  disconnecting,
}: {
  projectId: string;
  streamId: string;
  typeField: string | null;
  client: StreamClient;
  onClose: () => void;
  onDisconnect: () => void;
  disconnecting: boolean;
}) {
  const { t } = useTranslation();
  const detail = useStreamClient(projectId, streamId, client.id);
  const agent = describeAgent(client.agent);
  const AgentIcon = AGENT_ICONS[agent.kind];
  const now = useNow(1000);
  const received = detail.data?.eventsReceived ?? client.eventsReceived;

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/60 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[480px] flex-col border-l border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-slide-in-right">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
              <AgentIcon className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col">
              <DialogPrimitive.Title
                className="truncate text-base font-semibold"
                title={client.agent}
              >
                {agent.name}
              </DialogPrimitive.Title>
              <span className="truncate font-mono text-xs text-fg-muted">{client.address}</span>
            </span>
            <DialogPrimitive.Description className="sr-only">
              {t("streams.connection.client.description")}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label={t("common.close")}
              className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconClose className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
            <dl className="grid grid-cols-2 gap-3">
              {[
                {
                  label: t("streams.connection.client.connectedFor"),
                  value: lasted(now - Date.parse(client.connectedAt)),
                },
                { label: t("streams.connection.client.received"), value: NUMBER.format(received) },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col gap-1 rounded-xl bg-subtle px-4 py-3"
                >
                  <dt className="text-xs text-fg-subtle">{item.label}</dt>
                  <dd className="text-lg leading-tight font-semibold tabular-nums">{item.value}</dd>
                </div>
              ))}
            </dl>
            {detail.data ? (
              <>
                <Subscription subscription={detail.data.subscription} />
                <History history={detail.data.history} />
                <Recent recent={detail.data.recent} typeField={typeField} />
              </>
            ) : (
              <Skeleton className="h-64 w-full rounded-xl" />
            )}
          </div>

          <div className="flex justify-end border-t border-line px-5 py-4">
            <Button variant="danger" size="sm" onClick={onDisconnect} disabled={disconnecting}>
              {t("streams.connection.client.disconnect")}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
