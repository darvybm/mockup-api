import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LiveBars } from "@/components/ui/LiveBars";

import {
  FeatureAuth,
  FeatureContract,
  FeatureDocs,
  FeatureInspector,
  FeatureLatency,
  FeaturePortability,
  FeatureRules,
  FeatureSnapshots,
  FeatureTemplates,
} from "@/components/icons";
import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { useTicker } from "@/lib/use-ticker";

import { METHOD_FILLS } from "./band";
import { BlockHeading } from "./BlockHeading";
import { InDevelopment } from "./InDevelopment";
import { RollingValue } from "./RollingValue";

const LOG = [
  ["12:04:31", "GET", "/books?page=2", 200, 34],
  ["12:04:30", "POST", "/auth/login", 200, 120],
  ["12:04:28", "PATCH", "/books/42", 200, 41],
  ["12:04:27", "GET", "/stats/sales", 503, 802],
  ["12:04:25", "DELETE", "/books/17", 204, 18],
  ["12:04:22", "GET", "/authors?expand=books", 200, 56],
] as const;

const METHOD_COLORS: Record<string, string> = {
  GET: "text-method-get",
  POST: "text-method-post",
  PATCH: "text-method-patch",
  DELETE: "text-method-delete",
};

/** Request log that scrolls endlessly, as the live inspector does. */
function InspectorVisual() {
  const { t } = useTranslation();
  return (
    <div className="absolute inset-0 flex flex-col px-4 pt-3 font-mono text-[11px]">
      <span className="flex items-center gap-1.5 self-end rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-medium text-success">
        <LiveBars className="h-2.5" />
        {t("landing.features.inspector.listening")}
      </span>
      <div className="mt-1 min-h-0 flex-1 overflow-hidden mask-[linear-gradient(transparent,#000_20%,#000_80%,transparent)]">
        {/* The list is doubled so the loop is seamless. */}
        <div className="animate-ticker">
          {(["a", "b"] as const).flatMap((copy) =>
            LOG.map(([time, method, path, status, ms]) => (
              <div key={`${copy}-${time}`} className="flex items-center gap-2 py-1">
                <span className="text-fg-subtle">{time}</span>
                <span className={cn("w-12 font-semibold", METHOD_COLORS[method])}>{method}</span>
                <span className="flex-1 truncate text-fg">{path}</span>
                <span className={status >= 500 ? "text-danger" : "text-success"}>{status}</span>
                <span className="w-12 text-right text-fg-subtle">{ms} ms</span>
              </div>
            )),
          )}
        </div>
      </div>
    </div>
  );
}

const BAR_HEIGHTS = [30, 45, 38, 60, 52, 75, 48, 90, 64, 42, 70, 55, 95, 50];

function LatencyVisual() {
  return (
    <div className="absolute inset-x-4 top-3 bottom-3 flex flex-col">
      <div className="flex items-center justify-between font-mono text-[10px] text-fg-subtle">
        <span>ms</span>
        <span className="rounded-full bg-danger/15 px-2 py-0.5 text-danger">p95 640 ms</span>
      </div>
      <div className="mt-2 flex flex-1 items-end gap-1.5">
        {BAR_HEIGHTS.map((height, index) => (
          <span
            key={height}
            className={cn(
              "flex-1 origin-bottom animate-bar rounded-t-sm",
              height > 85 ? "bg-danger" : "bg-brand",
            )}
            style={{ height: `${height}%`, animationDelay: `${index * 90}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

const SOURCES = ["header", "query", "body $.path", "path"] as const;
const nextIndex = (length: number) => (current: number) => (current + 1) % length;

/** The rule source being evaluated moves from chip to chip. */
function RulesVisual({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  useTicker(running, 900, () => setActive(nextIndex(SOURCES.length)));
  return (
    <div className="absolute inset-0 flex items-center gap-3 px-5">
      <span className="rounded-lg bg-brand px-2.5 py-1.5 font-mono text-sm font-bold text-brand-fg">
        if
      </span>
      <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
        {SOURCES.map((source, index) => (
          <span
            key={source}
            className={cn(
              "rounded-md px-2 py-1 transition-colors duration-300",
              index === active ? "bg-brand/25 text-fg" : "bg-[#2C323C] text-fg-subtle",
            )}
          >
            {source === "path" ? t("landing.features.rules.route") : source}
          </span>
        ))}
      </div>
    </div>
  );
}

const PAGINATION = [
  { style: "page", meta: '"page": 2, "total": 120' },
  { style: "offset", meta: '"offset": 20, "limit": 20' },
  { style: "cursor", meta: '"next": "b3Jk…"' },
] as const;

/** The pagination style switches on its own and the response meta follows it. */
function ContractVisual({ running }: { running: boolean }) {
  const [active, setActive] = useState(0);
  useTicker(running, 2000, () => setActive(nextIndex(PAGINATION.length)));
  const current = PAGINATION[active] ?? PAGINATION[0];

  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-3 px-5 font-mono text-[11px]">
      <div className="leading-relaxed text-fg-muted">
        <div>
          {"{ "}
          <span className="text-method-post">"data"</span>
          {": [ … ],"}
        </div>
        <div className="pl-2">
          <span className="text-method-post">"meta"</span>
          {": { "}
          <RollingValue value={current.meta} className="text-fg" />
          {" } }"}
        </div>
      </div>
      <div className="inline-flex self-start rounded-lg bg-[#2C323C] p-0.5">
        {PAGINATION.map((option, index) => (
          <span
            key={option.style}
            className={cn(
              "rounded-md px-2.5 py-1 transition-colors duration-300",
              index === active ? "bg-brand text-brand-fg" : "text-fg-subtle",
            )}
          >
            {option.style}
          </span>
        ))}
      </div>
    </div>
  );
}

const SNAPSHOTS = ["v1", "v2", "v3", "v4"] as const;

/** A restore marker travels along saved versions. */
function SnapshotsVisual({ running }: { running: boolean }) {
  const [active, setActive] = useState(SNAPSHOTS.length - 1);
  useTicker(running, 1400, () => setActive(nextIndex(SNAPSHOTS.length)));
  return (
    <div className="absolute inset-0 flex items-center gap-4 px-6">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand text-lg font-bold text-brand-fg">
        ↺
      </span>
      <div className="relative flex flex-1 items-center justify-between font-mono text-[10px]">
        <span className="absolute inset-x-0 top-1.5 h-0.5 rounded-full bg-[#2C323C]" />
        {SNAPSHOTS.map((version, index) => (
          <span key={version} className="relative flex flex-col items-center gap-1.5">
            <span
              className={cn(
                "size-3.5 rounded-full transition-[background-color,transform] duration-300",
                index === active ? "scale-125 bg-brand" : "bg-[#3A414C]",
              )}
            />
            <span className={index === active ? "text-fg" : "text-fg-subtle"}>{version}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function DocsVisual() {
  return (
    <div className="absolute inset-0 flex items-center gap-4 px-6">
      <span className="rounded-lg bg-success/15 px-2.5 py-2 font-mono text-sm font-semibold text-success">
        3.1
      </span>
      <div className="flex flex-1 flex-col gap-2">
        {[85, 60, 72].map((width, index) => (
          <span
            key={width}
            className="h-2 animate-pulse rounded-full bg-[#2C323C]"
            style={{ width: `${width}%`, animationDelay: `${index * 200}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

const AUTH_SCHEMES = [
  { name: "API key", header: "X-API-Key: mk_live_••••" },
  { name: "Bearer JWT", header: "Authorization: Bearer eyJhbGci…" },
  { name: "Basic", header: "Authorization: Basic ZGVtbzo…" },
] as const;

/** The active scheme rotates; a request with its credentials passes, one without them is refused. */
function AuthVisual({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  useTicker(running, 1800, () => setActive(nextIndex(AUTH_SCHEMES.length)));
  const scheme = AUTH_SCHEMES[active] ?? AUTH_SCHEMES[0];
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-3 px-5 font-mono text-[11px]">
      <div className="flex flex-wrap gap-1.5">
        {AUTH_SCHEMES.map((option, index) => (
          <span
            key={option.name}
            className={cn(
              "rounded-md px-2 py-1 transition-colors duration-300",
              index === active ? "bg-brand text-brand-fg" : "bg-[#2C323C] text-fg-subtle",
            )}
          >
            {option.name}
          </span>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-lg bg-[#2C323C] px-3 py-2">
        <RollingValue value={scheme.header} className="min-w-0 flex-1 truncate text-fg" />
        <span className="rounded bg-success/20 px-1.5 py-0.5 font-semibold text-success">200</span>
      </div>
      <div className="flex items-center gap-2 px-3 text-fg-subtle">
        <span className="flex-1">{t("landing.features.auth.noCredentials")}</span>
        <span className="rounded bg-danger/20 px-1.5 py-0.5 font-semibold text-danger">401</span>
      </div>
    </div>
  );
}

/** Specs and commands flow into a project, which flows out as a JSON file. */
function PortabilityVisual() {
  return (
    <div className="absolute inset-0 flex items-center gap-3 px-5 font-mono text-[11px]">
      <div className="flex flex-col gap-2">
        <span className="rounded-md bg-[#2C323C] px-2 py-1 text-fg">openapi.yaml</span>
        <span className="rounded-md bg-[#2C323C] px-2 py-1 text-fg">curl -X POST …</span>
      </div>
      <span className="flex-1 animate-pulse border-t-2 border-dashed border-brand/60" />
      <span className="rounded-lg bg-brand px-2.5 py-1.5 font-semibold text-brand-fg">
        Bookstore
      </span>
      <span className="flex-1 animate-pulse border-t-2 border-dashed border-brand/60 [animation-delay:500ms]" />
      <span className="rounded-md bg-success/20 px-2 py-1 text-success">.json</span>
    </div>
  );
}

const TEMPLATE_REQUESTS = [
  { path: "/users/42", user: "ana" },
  { path: "/users/7", user: "luis" },
  { path: "/users/128", user: "marta" },
] as const;

/** A response template and what it renders for each incoming request. */
function TemplatesVisual({ running }: { running: boolean }) {
  const [active, setActive] = useState(0);
  useTicker(running, 1800, () => setActive(nextIndex(TEMPLATE_REQUESTS.length)));
  const request = TEMPLATE_REQUESTS[active] ?? TEMPLATE_REQUESTS[0];
  const id = request.path.split("/").at(-1) ?? "";

  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-2 px-5 font-mono text-[11px]">
      <div className="rounded-md bg-[#2C323C] px-2.5 py-1.5 text-fg-muted">
        {"{ "}
        <span className="text-method-post">"id"</span>:{" "}
        <span className="text-brand-text">{"{{path.id}}"}</span>,{" "}
        <span className="text-method-post">"user"</span>:{" "}
        <span className="text-brand-text">{"{{header.user}}"}</span>
        {" }"}
      </div>
      <div className="flex items-center gap-2 px-1 text-fg-subtle">
        <span className={cn("rounded px-1.5 py-0.5 font-semibold", METHOD_FILLS.GET)}>GET</span>
        <RollingValue value={request.path} className="text-fg" />
      </div>
      <div className="rounded-md bg-success/15 px-2.5 py-1.5 text-fg">
        {"{ "}
        <span className="text-method-post">"id"</span>:{" "}
        <RollingValue value={id} className="text-method-put" />,{" "}
        <span className="text-method-post">"user"</span>:{" "}
        <RollingValue value={`"${request.user}"`} className="text-method-get" />
        {" }"}
      </div>
    </div>
  );
}

const ADVANCE_MS = 4500;

/**
 * The supporting features as a list and a stage: the list names every feature, and the stage
 * shows the live demo of the selected one, enlarged. The selection advances on its own until the
 * visitor takes over: hovering pauses it, and a click or keyboard focus stops it for good. It never
 * advances under reduced motion.
 */
export function FeatureGrid() {
  const { t } = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>(0.2);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const reducedMotion = useReducedMotion();

  const features = [
    { key: "inspector", icon: FeatureInspector, inDevelopment: true, visual: <InspectorVisual /> },
    { key: "latency", icon: FeatureLatency, inDevelopment: false, visual: <LatencyVisual /> },
    {
      key: "rules",
      icon: FeatureRules,
      inDevelopment: false,
      visual: <RulesVisual running={inView} />,
    },
    {
      key: "auth",
      icon: FeatureAuth,
      inDevelopment: false,
      visual: <AuthVisual running={inView} />,
    },
    {
      key: "templates",
      icon: FeatureTemplates,
      inDevelopment: false,
      visual: <TemplatesVisual running={inView} />,
    },
    {
      key: "contract",
      icon: FeatureContract,
      inDevelopment: true,
      visual: <ContractVisual running={inView} />,
    },
    {
      key: "snapshots",
      icon: FeatureSnapshots,
      inDevelopment: true,
      visual: <SnapshotsVisual running={inView} />,
    },
    {
      key: "portability",
      icon: FeaturePortability,
      inDevelopment: true,
      visual: <PortabilityVisual />,
    },
    { key: "docs", icon: FeatureDocs, inDevelopment: true, visual: <DocsVisual /> },
  ] as const;

  const advancing = inView && !paused && !stopped && !reducedMotion;
  useTicker(advancing, ADVANCE_MS, () => setActive(nextIndex(features.length)));
  const current = features[active] ?? features[0];

  return (
    <div ref={ref} className="relative flex flex-col gap-10">
      <StageStroke drawn={inView} />
      <BlockHeading
        title={t("landing.features.title")}
        highlight={t("landing.features.highlight")}
        description={t("landing.features.description")}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div
          role="tablist"
          tabIndex={-1}
          onMouseLeave={() => setPaused(false)}
          aria-orientation="vertical"
          className="flex flex-col"
        >
          {features.map((feature, index) => {
            const selected = index === active;
            return (
              <button
                key={feature.key}
                type="button"
                role="tab"
                id={`feature-tab-${feature.key}`}
                aria-selected={selected}
                aria-controls="feature-stage"
                onClick={() => {
                  setActive(index);
                  setStopped(true);
                }}
                onMouseEnter={() => {
                  setActive(index);
                  setPaused(true);
                }}
                onFocus={() => {
                  setActive(index);
                  setStopped(true);
                }}
                className="group relative border-b border-[rgb(115_115_115/0.25)] py-3.5 text-left outline-none first:border-t focus-visible:bg-white/3"
              >
                <span
                  className={cn(
                    "flex flex-wrap items-center gap-x-3 gap-y-1 font-semibold tracking-tight transition-colors duration-300",
                    selected ? "text-fg" : "text-fg-subtle group-hover:text-fg-muted",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "transition-colors duration-300",
                      selected ? "text-brand" : "text-fg-subtle group-hover:text-fg-muted",
                    )}
                  >
                    <feature.icon className="block size-6" />
                  </span>
                  {t(`landing.features.${feature.key}.title`)}
                  {feature.inDevelopment && <InDevelopment />}
                </span>
                <span
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-500",
                    selected ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                  )}
                >
                  <span className="overflow-hidden">
                    <span className="block pt-1.5 pl-9 text-sm leading-relaxed text-fg-muted">
                      {t(`landing.features.${feature.key}.description`)}
                    </span>
                  </span>
                </span>
                {selected && advancing && (
                  <span
                    key={active}
                    aria-hidden
                    className="absolute inset-x-0 -bottom-px h-px origin-left animate-[progress_linear_both] bg-brand"
                    style={{ animationDuration: `${ADVANCE_MS}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div
          id="feature-stage"
          role="tabpanel"
          aria-labelledby={`feature-tab-${current.key}`}
          className="relative grid min-h-[340px] place-items-center overflow-hidden rounded-3xl bg-[#21262E] bg-[radial-gradient(rgb(255_255_255/0.1)_1px,transparent_1px)] bg-size-[16px_16px]"
        >
          {/* The demo is decorative; screen readers get the feature's description instead. */}
          <p className="sr-only">{t(`landing.features.${current.key}.description`)}</p>
          <div aria-hidden key={current.key} className="animate-pop-in">
            {/* The demos are drawn for small cards; the stage shows them enlarged. */}
            <div className="relative h-[180px] w-[min(420px,80vw)] origin-center sm:scale-125 lg:scale-[1.4]">
              {current.visual}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Brand stroke beside the heading: the three dots and a line that curves down into the stage,
 * drawn once the section is on screen. Large screens only.
 */
function StageStroke({ drawn }: { drawn: boolean }) {
  const stroke = {
    pathLength: 1,
    strokeDasharray: "1",
    strokeDashoffset: drawn ? undefined : 1,
    stroke: "currentColor",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;

  return (
    <svg
      aria-hidden
      viewBox="0 0 520 240"
      fill="none"
      className="pointer-events-none absolute top-0 right-[10%] hidden h-[240px] w-[520px] text-stroke-faint lg:block"
    >
      <g
        fill="currentColor"
        className={cn("transition-opacity duration-500", !drawn && "opacity-0")}
      >
        <circle cx="24" cy="78" r="7" />
        <circle cx="50" cy="66" r="7" />
        <circle cx="76" cy="54" r="7" />
      </g>
      <path
        {...stroke}
        d="M102 44C210 0 330 10 392 62C450 110 462 155 462 210"
        strokeWidth={12}
        className={drawn ? "animate-draw" : undefined}
        style={{ animationDuration: "1.6s", animationDelay: "200ms" }}
      />
      <path
        {...stroke}
        d="M440 190l22 24 22-24"
        strokeWidth={12}
        className={drawn ? "animate-draw" : undefined}
        style={{ animationDuration: "400ms", animationDelay: "1.75s" }}
      />
    </svg>
  );
}
