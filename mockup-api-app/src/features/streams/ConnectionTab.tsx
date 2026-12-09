import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconCopy, NavStreams } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { useProject } from "@/features/projects/api";
import { LiveBars } from "@/components/ui/LiveBars";
import { cn } from "@/lib/cn";

import { useDisconnectClient, useStreamClients, type StreamClient, type StreamDetail } from "./api";
import { ClientDrawer } from "./ClientDrawer";
import { ControlApi } from "./ControlApi";
import { AGENT_ICONS, describeAgent, lasted } from "./client-agent";
import { NUMBER, rateOf, streamUrl } from "./stream-format";
import { ratesAround, useLiveSeries, useNow } from "./stream-live";
import { SHELL_TOOL, SNIPPET_FORMATS, streamSnippet, type SnippetFormat } from "./stream-snippets";
import { ChannelChip, MiniBars } from "./StreamParts";

/** What a client can ask of the stream, by channel: query parameters or messages it sends. */
const CONTROLS = {
  SSE: [
    { code: "?entities=a-01,a-02", key: "entities" },
    { code: "Last-Event-ID", key: "lastEventId" },
  ],
  WEBSOCKET: [
    { code: '{"type":"subscribe","entities":[…]}', key: "subscribe" },
    { code: '{"type":"pause"}', key: "pause" },
    { code: '{"type":"resume"}', key: "resume" },
  ],
} as const;

const BARS = 10;

/**
 * One client: what program it is, where it connects from, how long it has been connected, and
 * the events it has received, counted up while the stream runs.
 */
function ClientRow({
  client,
  fetchedAt,
  running,
  onOpen,
  onDisconnect,
  disconnecting,
}: {
  client: StreamClient;
  /** When the list was read: the count goes on from there. */
  fetchedAt: number;
  running: boolean;
  onOpen: () => void;
  onDisconnect: () => void;
  disconnecting: boolean;
}) {
  const { t } = useTranslation();
  const agent = describeAgent(client.agent);
  const AgentIcon = AGENT_ICONS[agent.kind];
  const connectedAt = Date.parse(client.connectedAt);
  const now = useNow(1000);
  const countedUntil = useNow(1000, running);
  // Events a second it has received on average, which goes on while the stream runs.
  const perSecond = client.eventsReceived / Math.max((fetchedAt - connectedAt) / 1000, 1);
  const events = Math.round(
    client.eventsReceived + perSecond * Math.max(0, (countedUntil - fetchedAt) / 1000),
  );
  const bars = useLiveSeries(ratesAround(perSecond, BARS), running, 60);

  return (
    <li className="group flex gap-1 py-2 first:pt-0 last:pb-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={t("streams.connection.openClient", { address: client.address })}
        className="-ml-2 flex min-w-0 flex-1 gap-3 rounded-xl p-2 text-left transition-colors hover:bg-subtle"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
          <AgentIcon className="size-[18px]" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-medium" title={client.agent}>
              {agent.name}
            </span>
            <span
              className="shrink-0 text-xs text-fg-subtle tabular-nums"
              title={t("streams.connection.connectedFor")}
            >
              {lasted(now - connectedAt)}
            </span>
          </span>
          <span className="truncate font-mono text-xs text-fg-muted">{client.address}</span>
          <span className="mt-1 flex items-center gap-2 text-xs text-fg-muted tabular-nums">
            <span className="font-medium text-fg">
              {t("streams.connection.received", { count: events, events: NUMBER.format(events) })}
            </span>
            <MiniBars values={bars} live={running} className="ml-auto" />
            <span className="text-right whitespace-nowrap">{rateOf(perSecond * 60, t)}</span>
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onDisconnect}
        disabled={disconnecting}
        aria-label={t("streams.connection.disconnect", { address: client.address })}
        title={t("streams.connection.disconnect", { address: client.address })}
        className="mt-2 -mr-1 grid size-7 shrink-0 place-items-center self-start rounded-lg text-fg-subtle opacity-0 transition group-hover:opacity-100 hover:bg-subtle hover:text-danger focus-visible:opacity-100"
      >
        <IconClose className="size-4" aria-hidden />
      </button>
    </li>
  );
}

/** The clients connected now, each with a way to drop it. */
function Clients({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const clients = useStreamClients(projectId, stream.id);
  const disconnect = useDisconnectClient(projectId, stream.id);
  const list = clients.data ?? [];
  const running = stream.status === "RUNNING";
  const [openId, setOpenId] = useState<string | null>(null);
  const open = list.find((client) => client.id === openId);
  const drop = (client: StreamClient, then?: () => void) =>
    disconnect.mutate(client.id, {
      onSuccess: () => {
        then?.();
        toast.success(t("streams.connection.disconnected"), client.address);
      },
    });

  return (
    <aside className="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
      <div className="flex items-center gap-3">
        <span className="text-lg leading-none font-semibold tabular-nums">
          {clients.isPending ? "…" : NUMBER.format(list.length)}
        </span>
        <span className="text-sm text-fg-muted">{t("streams.connection.connectedNow")}</span>
        {list.length > 0 && <LiveBars live={running} className="ml-auto h-4" />}
      </div>
      {clients.isPending ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : list.length === 0 ? (
        <EmptyState icon={NavStreams} title={t("streams.connection.nobody")} />
      ) : (
        <ul className="flex flex-col divide-y divide-line border-t border-line pt-4">
          {list.map((client) => (
            <ClientRow
              key={client.id}
              client={client}
              fetchedAt={clients.dataUpdatedAt}
              running={running}
              disconnecting={disconnect.isPending}
              onOpen={() => setOpenId(client.id)}
              onDisconnect={() => drop(client)}
            />
          ))}
        </ul>
      )}
      {open && (
        <ClientDrawer
          projectId={projectId}
          streamId={stream.id}
          typeField={stream.notices.length > 0 ? stream.typeField : null}
          client={open}
          onClose={() => setOpenId(null)}
          disconnecting={disconnect.isPending}
          onDisconnect={() => drop(open, () => setOpenId(null))}
        />
      )}
    </aside>
  );
}

/**
 * How to reach a stream: its address and protocol, code to connect in a few languages with the
 * project's credentials, what a client can ask of it, and who is connected now.
 */
export function ConnectionTab({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const project = useProject(projectId).data;
  const [format, setFormat] = useState<SnippetFormat>("shell");
  const url = project ? streamUrl(project.publicId, stream) : "";
  const auth = project?.auth;
  const code = url ? streamSnippet(stream, url, format, auth) : "";
  const authLabel =
    !auth || auth.type === "NONE"
      ? t("streams.connection.noAuth")
      : auth.type === "API_KEY"
        ? t("streams.connection.apiKey", { header: auth.apiKeyHeader || "X-API-Key" })
        : auth.type === "BEARER"
          ? t("editor.auth.types.BEARER")
          : t("editor.auth.types.BASIC");

  const facts = [
    {
      label: t("streams.connection.protocol"),
      value: t(`streams.connection.protocols.${stream.channel}`),
    },
    { label: t("streams.connection.auth"), value: authLabel },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
          <span className="flex min-w-0 items-center gap-2">
            <ChannelChip stream={stream} />
            <span className="truncate font-mono text-[15px]">{url}</span>
            {url && <CopyButton value={url} label={t("streams.detail.copyUrl")} />}
          </span>
          <dl className="flex flex-wrap gap-x-10 gap-y-3 border-t border-line pt-4">
            {facts.map((fact) => (
              <div key={fact.label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-fg-subtle">{fact.label}</dt>
                <dd className="text-sm font-medium">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium">{t("streams.connection.code")}</h2>
            <div className="flex items-center gap-2">
              <div role="tablist" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
                {SNIPPET_FORMATS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={format === option}
                    onClick={() => setFormat(option)}
                    className={cn(
                      "h-7 rounded-md px-3 text-xs font-medium transition-colors",
                      format === option
                        ? "bg-surface text-fg shadow-sm"
                        : "text-fg-muted hover:text-fg",
                    )}
                  >
                    {option === "shell"
                      ? SHELL_TOOL[stream.channel]
                      : t(`streams.connection.formats.${option}`)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(code)
                    .then(() => toast.success(t("console.copied")))
                }
                className="inline-flex h-8 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium transition-colors hover:bg-subtle"
              >
                <IconCopy className="size-4" aria-hidden />
                {t("console.copyCode")}
              </button>
            </div>
          </div>
          <CodeViewer
            value={code}
            language="text"
            label={t("streams.connection.code")}
            maxHeight="20rem"
          />
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium">
            {t(`streams.connection.controls.${stream.channel}`)}
          </h2>
          <ul className="flex flex-col gap-2">
            {CONTROLS[stream.channel].map((control) => (
              <li
                key={control.key}
                className="grid gap-1 rounded-xl bg-surface px-4 py-2.5 shadow-card sm:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] sm:items-center sm:gap-4"
              >
                <code className="truncate font-mono text-[13px] text-brand-text">
                  {control.code}
                </code>
                <span className="text-sm text-fg-muted">
                  {t(`streams.connection.control.${control.key}`)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <div id="control-api" className="scroll-mt-36">
          <ControlApi projectId={projectId} stream={stream} />
        </div>
      </div>

      <Clients projectId={projectId} stream={stream} />
    </div>
  );
}
