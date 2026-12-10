import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import {
  IconWarning,
  NavConsole,
  NavDocs,
  NavResources,
  NavScenarios,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { LineChart } from "@/components/ui/LineChart";
import { LiveBars } from "@/components/ui/LiveBars";
import { Skeleton } from "@/components/ui/Skeleton";
import { useConnections } from "@/features/connectors/api";
import { useEndpoints } from "@/features/endpoints/api";
import { useProjectUsage } from "@/features/endpoints/usage";
import { useInspectorStream, useRequestLogs } from "@/features/inspector/api";
import { NO_FILTERS } from "@/features/inspector/inspector-filters";
import { mockBaseUrl, useProject } from "@/features/projects/api";
import { ProjectBadge } from "@/features/projects/ProjectBadge";
import { useResources } from "@/features/resources/api";
import { useActiveScenario, useScenarios } from "@/features/scenarios/api";
import { useScenarioParts } from "@/features/scenarios/scenario-parts";
import { useRunningSequence, useSequences } from "@/features/scenarios/sequences-api";
import { useStreams } from "@/features/streams/api";
import { useNow } from "@/features/streams/stream-live";
import { useWebhooks } from "@/features/webhooks/api";
import { cn } from "@/lib/cn";

import { useOverview } from "./api";
import { Ideas, QuickActions, type Idea } from "./Shortcuts";
import {
  HourBars,
  ModuleTile,
  NextStep,
  RecentRequests,
  ShareBar,
  SURFACE,
  TopEndpoints,
  Welcome,
  type Step,
} from "./Panels";

const NUMBER = new Intl.NumberFormat("es");
const PERCENT = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });
const HOUR = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" });
const CHART_HEIGHT = 136;
/** A request this recent makes the project count as live. */
const LIVE_MS = 60_000;

const hideKey = (projectId: string) => `mockupapi:first-steps-hidden:${projectId}`;

/** The width of an element, followed as it changes; the element is given through the ref. */
function useWidth() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [setElement, width] as const;
}

/** A figure of the traffic card: its name above, its value below, quietly. */
function Figure({ label, value, tone }: { label: string; value: string; tone?: "danger" }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="truncate text-xs text-fg-muted">{label}</dt>
      <dd
        className={cn(
          "text-[15px] font-semibold tabular-nums",
          tone === "danger" ? "text-danger" : "text-fg",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/**
 * The first screen of a project: its traffic of the last day, each part of it at a glance, what
 * it answered last and what is used most. A new project gets a welcome with its first steps.
 */
export function OverviewPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const base = `/app/projects/${projectId}`;
  const project = useProject(projectId);
  const overview = useOverview(projectId);
  const resources = useResources(projectId);
  const endpoints = useEndpoints(projectId);
  const streams = useStreams(projectId);
  const webhooks = useWebhooks(projectId);
  const connections = useConnections(projectId);
  const usage = useProjectUsage(projectId);
  const logs = useRequestLogs(projectId, NO_FILTERS);
  useInspectorStream(projectId);
  const scenario = useActiveScenario(projectId);
  const sequence = useRunningSequence(projectId);
  const scenarios = useScenarios(projectId);
  const sequences = useSequences(projectId);
  const partsOf = useScenarioParts();
  const now = useNow(15_000);
  const [chartRef, chartWidth] = useWidth();
  const [hidden, setHidden] = useState(
    () => globalThis.localStorage?.getItem(hideKey(projectId)) === "1",
  );

  const data = overview.data;
  if (
    !project.data ||
    !data ||
    !resources.data ||
    !endpoints.data ||
    !streams.data ||
    !webhooks.data
  ) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-16 w-80 rounded-xl" />
        <Skeleton className="h-80 rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-40 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  const allResources = resources.data;
  const allEndpoints = endpoints.data.content;
  const allStreams = streams.data;
  const allWebhooks = webhooks.data;
  const pieces = allResources.length + allEndpoints.length + allStreams.length + allWebhooks.length;
  const recent = logs.data ?? [];

  const steps: Step[] = [
    {
      key: "resource",
      icon: NavResources,
      done: allResources.length > 0,
      to: `${base}/resources?new=1`,
    },
    { key: "request", icon: NavConsole, done: data.hasRequests, to: `${base}/console` },
    { key: "stream", icon: NavStreams, done: allStreams.length > 0, to: `${base}/streams` },
    { key: "webhook", icon: NavWebhooks, done: allWebhooks.length > 0, to: `${base}/webhooks` },
    { key: "docs", icon: NavDocs, done: data.docsShared, to: `${base}/docs` },
  ];
  const hide = () => {
    globalThis.localStorage?.setItem(hideKey(projectId), "1");
    setHidden(true);
  };

  // The last day.
  const totals = data.ok.map((value, index) => value + (data.errors[index] ?? 0));
  const requests = totals.reduce((sum, value) => sum + value, 0);
  const failed = data.errors.reduce((sum, value) => sum + value, 0);
  const errorRate = requests > 0 ? (failed / requests) * 100 : null;
  const peak = requests > 0 ? totals.indexOf(Math.max(...totals)) : -1;
  const hourLabels = data.hours.map((hour) => HOUR.format(new Date(hour)));
  const running = allStreams.filter((stream) => stream.status === "RUNNING");
  const eventsPerMinute = running.reduce((sum, stream) => sum + stream.eventsPerMinute, 0);
  const hours = allWebhooks[0]?.recent.length ?? 0;
  const deliveredOk = Array.from({ length: hours }, (_, index) =>
    allWebhooks.reduce((sum, webhook) => sum + (webhook.recent[index]?.ok ?? 0), 0),
  );
  const deliveredFailed = Array.from({ length: hours }, (_, index) =>
    allWebhooks.reduce((sum, webhook) => sum + (webhook.recent[index]?.failed ?? 0), 0),
  );
  const okDeliveries = deliveredOk.reduce((sum, value) => sum + value, 0);
  const deliveries = okDeliveries + deliveredFailed.reduce((sum, value) => sum + value, 0);
  const records = allResources.reduce((sum, resource) => sum + resource.recordCount, 0);
  const failing = (connections.data ?? []).filter((connection) => connection.status === "ERROR");
  const live =
    running.length > 0 || recent.some((log) => now - Date.parse(log.handledAt) < LIVE_MS);
  const ranked = allEndpoints
    .map((endpoint) => ({
      endpoint,
      requests: usage.data?.byEndpoint.get(endpoint.id)?.requests ?? 0,
    }))
    .filter((entry) => entry.requests > 0)
    .toSorted((a, b) => b.requests - a.requests)
    .slice(0, 5);
  const url = mockBaseUrl(project.data.publicId);
  // Suggestions from how the project stands, the most pressing first.
  const ideas: Idea[] = [];
  const failingEndpoint = allEndpoints.find((candidate) => {
    const stats = usage.data?.byEndpoint.get(candidate.id);
    return stats !== undefined && stats.requests >= 20 && stats.errors / stats.requests >= 0.1;
  });
  const failingStats = failingEndpoint && usage.data?.byEndpoint.get(failingEndpoint.id);
  if (failingEndpoint && failingStats) {
    ideas.push({
      key: `errors-${failingEndpoint.id}`,
      tone: "warning",
      text: t("overview.ideas.endpointErrors", {
        route: `${failingEndpoint.method} ${failingEndpoint.pathTemplate}`,
        value: Math.round((failingStats.errors / failingStats.requests) * 100),
      }),
      action: t("overview.ideas.endpointErrorsAction"),
      to: `${base}/endpoints/${failingEndpoint.id}`,
    });
  }
  const paused = allStreams.filter((stream) => stream.status !== "RUNNING");
  if (paused[0]) {
    ideas.push({
      key: "paused",
      tone: "warning",
      text: t("overview.ideas.streamPaused", { count: paused.length, name: paused[0].name }),
      action: t("overview.ideas.streamPausedAction"),
      to: paused.length === 1 ? `${base}/streams/${paused[0].id}` : `${base}/streams`,
    });
  }
  const streamed = new Set(allStreams.map((stream) => stream.resourcePath));
  const lonely = allResources.find(
    (resource) => resource.recordCount > 0 && !streamed.has(resource.basePath),
  );
  if (lonely) {
    ideas.push({
      key: "resource-stream",
      text: t("overview.ideas.resourceStream", {
        name: lonely.name,
        count: NUMBER.format(lonely.recordCount),
      }),
      action: t("overview.ideas.resourceStreamAction"),
      to: `${base}/resources/${lonely.id}`,
    });
  }
  const watched = new Set(
    allWebhooks.flatMap((webhook) =>
      webhook.trigger.kind === "RESOURCE" ? [webhook.trigger.resourcePath] : [],
    ),
  );
  const unwatched = allResources.find((resource) => !watched.has(resource.basePath));
  if (unwatched) {
    ideas.push({
      key: "resource-webhook",
      text: t("overview.ideas.resourceWebhook", { name: unwatched.name }),
      action: t("overview.ideas.resourceWebhookAction"),
      to: `${base}/webhooks?new=1`,
    });
  }
  if (!data.docsShared) {
    ideas.push({
      key: "docs",
      text: t("overview.ideas.docs"),
      action: t("overview.ideas.docsAction"),
      to: `${base}/docs`,
    });
  }
  const someScenario = scenarios.data?.[0];
  if (!scenario && someScenario) {
    ideas.push({
      key: "scenario",
      text: t("overview.ideas.scenario", { name: someScenario.name }),
      action: t("overview.ideas.scenarioAction"),
      to: `${base}/scenarios/${someScenario.id}`,
    });
  }
  if ((scenarios.data?.length ?? 0) >= 2 && sequences.data?.length === 0) {
    ideas.push({
      key: "sequence",
      text: t("overview.ideas.sequence"),
      action: t("overview.ideas.sequenceAction"),
      to: `${base}/scenarios`,
    });
  }

  const scenarioParts = scenario
    ? partsOf(scenario)
        .map((part) => part.label)
        .join(", ")
    : "";

  const header = (
    <div className="relative">
      <div
        aria-hidden
        className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-56 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
      />
      <div className="relative flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <ProjectBadge
            project={project.data}
            className="size-12 rounded-t-[14px] rounded-b-[7px] [&>svg]:size-6"
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="truncate text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {project.data.name}
            </h1>
            {project.data.description && (
              <p className="truncate text-sm text-fg-muted">{project.data.description}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-2 text-sm text-fg-muted">
            <LiveBars live={live} />
            {live ? t("overview.live") : t("overview.idle")}
          </span>
          <span className="inline-flex h-10 min-w-0 items-center gap-1 rounded-xl bg-surface pr-1 pl-3.5 font-mono text-sm text-fg-muted shadow-card">
            <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
            <CopyButton value={url} label={t("nav.copyMockUrl")} />
          </span>
        </div>
      </div>
    </div>
  );

  if (pieces === 0) {
    return (
      <div className="flex flex-col gap-8">
        {header}
        <Welcome steps={steps} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {header}

      {!hidden && <NextStep steps={steps} onHide={hide} />}

      {failing.length > 0 && (
        <Link
          to={`${base}/settings#connections`}
          className="flex items-center gap-3 rounded-xl bg-danger/8 px-4 py-3 text-sm text-danger transition-colors hover:bg-danger/12"
        >
          <IconWarning className="size-[18px] shrink-0" aria-hidden />
          <span className="flex-1">
            {t("overview.connectionsFailing", {
              count: failing.length,
              names: failing.map((connection) => connection.name).join(", "),
            })}
          </span>
        </Link>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 py-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] xl:gap-12">
        <QuickActions base={base} />
        <Ideas ideas={ideas.slice(0, 2)} />
      </div>

      <section
        aria-labelledby="pulse-title"
        className={cn(
          SURFACE,
          "grid gap-6 p-5 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] lg:items-center lg:gap-10",
        )}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <h2 id="pulse-title" className="text-sm text-fg-muted">
              {t("overview.pulse.title")}
            </h2>
            <p className="text-[36px] leading-none font-bold tracking-[-0.03em] tabular-nums">
              {NUMBER.format(requests)}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-4">
            <Figure
              label={t("overview.pulse.errors")}
              value={errorRate === null ? "—" : `${PERCENT.format(errorRate)} %`}
              tone={errorRate !== null && errorRate >= 5 ? "danger" : undefined}
            />
            <Figure
              label={t("overview.pulse.latency")}
              value={data.p95LatencyMs === null ? "—" : `${NUMBER.format(data.p95LatencyMs)} ms`}
            />
            <Figure
              label={t("overview.pulse.peak")}
              value={peak >= 0 ? (hourLabels[peak] ?? "—") : "—"}
            />
          </dl>
        </div>
        <div ref={chartRef} style={{ height: CHART_HEIGHT }} className="min-w-0">
          {chartWidth > 0 && (
            <LineChart
              values={totals}
              labels={hourLabels}
              formatValue={(value) => t("overview.pulse.perHour", { value: NUMBER.format(value) })}
              formatTick={(value) => NUMBER.format(value)}
              label={t("overview.pulse.chart", { count: requests })}
              width={chartWidth}
              height={CHART_HEIGHT}
              xTicks={[
                t("overview.pulse.dayAgo"),
                t("overview.pulse.halfDayAgo"),
                t("overview.pulse.now"),
              ]}
            />
          )}
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ModuleTile
          icon={NavResources}
          title={t("overview.tiles.resources")}
          value={t("overview.tiles.records", { count: records, value: NUMBER.format(records) })}
          hint={t("overview.tiles.resourcesHint", { count: allResources.length })}
          footer={
            <ShareBar
              label={t("overview.tiles.resourcesBar")}
              parts={allResources.map((resource) => ({
                key: resource.id,
                name: resource.name,
                value: resource.recordCount,
              }))}
            />
          }
          to={`${base}/resources`}
        />
        <ModuleTile
          icon={NavStreams}
          title={t("overview.tiles.streams")}
          value={
            allStreams.length > 0
              ? t("overview.tiles.perMinute", { value: NUMBER.format(eventsPerMinute) })
              : "—"
          }
          hint={
            allStreams.length > 0 ? (
              <>
                <LiveBars live={running.length > 0} className="h-2.5" />
                {t("overview.tiles.streamsHint", {
                  running: running.length,
                  total: allStreams.length,
                })}
              </>
            ) : (
              t("overview.tiles.none")
            )
          }
          footer={
            <ShareBar
              label={t("overview.tiles.streamsBar")}
              parts={allStreams.map((stream) => ({
                key: stream.id,
                name: stream.name,
                value: stream.eventsPerMinute,
                muted: stream.status !== "RUNNING",
              }))}
            />
          }
          to={`${base}/streams`}
        />
        <ModuleTile
          icon={NavWebhooks}
          title={t("overview.tiles.webhooks")}
          value={deliveries > 0 ? `${PERCENT.format((okDeliveries / deliveries) * 100)} %` : "—"}
          hint={
            deliveries > 0
              ? t("overview.tiles.webhooksHint", { count: deliveries })
              : allWebhooks.length > 0
                ? t("overview.tiles.noDeliveries")
                : t("overview.tiles.none")
          }
          tone={deliveries > 0 && okDeliveries / deliveries < 0.9 ? "danger" : "default"}
          footer={
            deliveries > 0 ? (
              <HourBars
                values={deliveredOk}
                failed={deliveredFailed}
                label={t("overview.tiles.webhooksBars")}
              />
            ) : undefined
          }
          to={`${base}/webhooks`}
        />
        <ModuleTile
          icon={NavScenarios}
          title={t("overview.tiles.scenario")}
          value={scenario?.name ?? t("overview.tiles.realData")}
          tone={scenario ? "success" : "default"}
          hint={
            sequence
              ? t("overview.tiles.sequence", { name: sequence.name })
              : scenario
                ? scenarioParts || t("scenarios.parts.none")
                : t("overview.tiles.noScenario")
          }
          to={`${base}/scenarios`}
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <RecentRequests base={base} logs={recent.slice(0, 7)} />
        <TopEndpoints base={base} ranked={ranked} />
      </div>
    </div>
  );
}
