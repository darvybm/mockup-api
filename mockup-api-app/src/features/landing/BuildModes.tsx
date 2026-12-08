import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LiveBars } from "@/components/ui/LiveBars";

import { cn } from "@/lib/cn";
import { useInView } from "@/lib/use-in-view";
import { useTicker } from "@/lib/use-ticker";

import { METHOD_FILLS } from "./band";
import { FrameColumnDivider, FrameDivider } from "./FrameDivider";
import { InDevelopment } from "./InDevelopment";

/**
 * Feature block: a small mono label with the brand's three dots, a two-tone headline (statement
 * in full colour, promise in grey) and the description, then a live illustration.
 */
function ModeCard({
  id,
  label,
  inDevelopment = false,
  title,
  highlight,
  description,
  children,
}: {
  id: string;
  label: string;
  inDevelopment?: boolean;
  title: string;
  highlight: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <article id={id} className="flex scroll-mt-28 flex-col gap-7">
      <header className="flex flex-col gap-4 px-1">
        <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
          <span aria-hidden className="inline-flex gap-[3px]">
            <span className="size-1 rounded-full bg-brand" />
            <span className="size-1 rounded-full bg-brand/70" />
            <span className="size-1 rounded-full bg-brand/40" />
          </span>
          {label}
          {inDevelopment && <InDevelopment />}
        </span>
        <h3 className="max-w-md text-[26px] leading-[1.2] font-semibold tracking-[-0.025em] sm:text-[28px]">
          {title} <span className="font-medium text-fg-subtle">{highlight}</span>
        </h3>
        <p className="max-w-md text-[15px] leading-relaxed text-fg-muted">{description}</p>
      </header>
      <div aria-hidden className="relative flex-1 px-1">
        <div className="pointer-events-none absolute -inset-x-6 -inset-y-8 bg-[radial-gradient(rgb(255_255_255/0.14)_1.2px,transparent_1.2px)] mask-[radial-gradient(ellipse_at_center,#000_20%,transparent_70%)] bg-size-[18px_18px]" />
        <div className="relative h-full">{children}</div>
      </div>
    </article>
  );
}

/** Filled chips of the illustrations, straight on the band (no surrounding card). */
const CHIP = "rounded-lg bg-[#2C323C]";

const FIELDS = [
  { name: "title", type: "string" },
  { name: "price", type: "decimal" },
  { name: "authorId", type: "→ authors" },
  { name: "publishedAt", type: "date" },
];

/** The CRUD MockupAPI derives from the resource, with the response each one gives. */
const GENERATED = [
  { method: "GET", path: "/books", key: "list", status: 200 },
  { method: "GET", path: "/books/{id}", key: "detail", status: 200 },
  { method: "POST", path: "/books", key: "create", status: 201 },
  { method: "PATCH", path: "/books/{id}", key: "update", status: 200 },
  { method: "DELETE", path: "/books/{id}", key: "remove", status: 204 },
] as const;

const nextEndpoint = (current: number) => (current + 1) % GENERATED.length;

/** A resource (its fields) on the left, and the endpoints generated from it on the right. */
function ResourcesVisual() {
  const { t } = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>(0.35);
  const [active, setActive] = useState(0);
  useTicker(inView, 1800, () => setActive(nextEndpoint));
  const current = GENERATED[active] ?? GENERATED[0];

  return (
    <div ref={ref} className="flex h-full flex-col gap-5 font-mono text-xs">
      <span
        className={cn(
          "inline-flex items-center gap-2 self-start rounded-full bg-[#0E1116] px-3 py-1.5 text-[11px] text-fg-subtle",
          inView ? "animate-pop-in" : "opacity-0",
        )}
      >
        <span className="size-1.5 rounded-full bg-brand" />
        <span className="font-semibold text-fg">books</span>
        <span className="border-l border-white/15 pl-2">
          {t("landing.modes.resources.summary", { fields: FIELDS.length, count: 120 })}
        </span>
      </span>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <ul className="flex flex-col gap-2">
          {FIELDS.map((field, index) => (
            <li
              key={field.name}
              className={cn(
                CHIP,
                "flex items-center justify-between gap-6 px-3 py-2",
                inView ? "animate-row-in" : "opacity-0",
              )}
              style={{ animationDelay: `${index * 110}ms` }}
            >
              <span>{field.name}</span>
              <span className="text-brand-text">{field.type}</span>
            </li>
          ))}
        </ul>

        <svg viewBox="0 0 40 12" className="hidden w-10 shrink-0 text-brand sm:block" fill="none">
          <path
            d="M2 6h32M30 2l5 4-5 4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray="1"
            className={inView ? "animate-draw" : "opacity-0"}
            style={{ animationDelay: "500ms", animationDuration: "500ms" }}
          />
        </svg>

        <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
          {GENERATED.map((endpoint, index) => {
            const selected = inView && index === active;
            return (
              <li
                key={`${endpoint.method}-${endpoint.path}`}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2.5 py-1.5 transition-[background-color,transform] duration-300",
                  selected ? "translate-x-1 bg-brand/20" : "bg-[#2C323C]",
                  inView ? "animate-row-in" : "opacity-0",
                )}
                style={{ animationDelay: `${700 + index * 110}ms` }}
              >
                <span
                  className={cn(
                    "w-14 shrink-0 rounded px-1 py-0.5 text-center text-[11px] font-semibold",
                    METHOD_FILLS[endpoint.method],
                  )}
                >
                  {endpoint.method}
                </span>
                <span className="truncate text-fg">{endpoint.path}</span>
                <span className="ml-auto hidden truncate text-[11px] text-fg-subtle xl:inline">
                  {t(`landing.modes.resources.endpoints.${endpoint.key}`)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Response of the highlighted endpoint. */}
      <div className="flex h-6 items-center overflow-hidden text-[11px] text-fg-subtle sm:justify-end">
        {inView && (
          <span key={active} className="animate-row-in">
            {current.method} {current.path} ←{" "}
            <span className="font-semibold text-success">{current.status}</span>{" "}
            {t(`landing.modes.resources.responses.${current.key}`)}
          </span>
        )}
      </div>
    </div>
  );
}

const ROUTES = [
  { path: "/orders", methods: ["GET", "POST"], depth: 0 },
  { path: "/{orderId}", methods: ["GET"], depth: 1 },
  { path: "/items", methods: ["POST"], depth: 2 },
];

/** Each request that arrives is matched against the rules; the matching one lights up. */
const FIRST_TRAFFIC = { request: "GET /orders  X-Role: admin", rule: 0 };
const TRAFFIC = [
  FIRST_TRAFFIC,
  { request: 'POST /orders/7/items  {"qty": 12}', rule: 1 },
  { request: "GET /orders/7", rule: 2 },
];

const nextStep = (current: number) => current + 1;

function EndpointsVisual() {
  const { t } = useTranslation();
  const { ref, inView } = useInView<HTMLDivElement>(0.35);
  const [step, setStep] = useState(0);
  useTicker(inView, 1800, () => setStep(nextStep));
  const traffic = TRAFFIC[step % TRAFFIC.length] ?? FIRST_TRAFFIC;

  const rules = [
    {
      condition: (
        <>
          <span className="text-fg">X-Role</span> <span className="text-fg-subtle">=</span>{" "}
          <span className="text-method-get">admin</span>
        </>
      ),
      status: 200,
    },
    { condition: <span className="text-fg">$.qty &gt; 10</span>, status: 409 },
    {
      condition: <span className="text-fg">{t("landing.modes.endpoints.sometimes")}</span>,
      status: 503,
      extra: "120–800 ms",
    },
  ];

  return (
    <div ref={ref} className="flex h-full flex-col gap-4 font-mono text-xs">
      <ul className="flex flex-col gap-2">
        {ROUTES.map((route, index) => (
          <li
            key={route.path}
            className={cn("flex items-center gap-2", inView ? "animate-row-in" : "opacity-0")}
            style={{ paddingLeft: route.depth * 22, animationDelay: `${index * 110}ms` }}
          >
            <span className="size-1.5 rounded-full bg-brand" />
            <span className={route.path.includes("{") ? "text-brand-text" : "text-fg"}>
              {route.path}
            </span>
            {route.methods.map((method) => (
              <span
                key={method}
                className={cn("rounded px-1.5 py-0.5 font-semibold", METHOD_FILLS[method])}
              >
                {method}
              </span>
            ))}
          </li>
        ))}
      </ul>

      {/* Incoming request, replaced by the next one with a slide. */}
      <div className="mt-auto flex h-8 items-center overflow-hidden">
        {inView && (
          <span
            key={step}
            className="inline-flex animate-toast-in items-center gap-2 rounded-full bg-[#0E1116] px-3 py-1.5 text-[11px] text-fg"
          >
            <LiveBars className="h-2.5" />
            {traffic.request}
          </span>
        )}
      </div>

      <ul className="flex flex-col gap-2">
        {rules.map((rule, index) => {
          const matched = inView && index === traffic.rule;
          return (
            <li
              key={rule.status}
              className={cn(
                "flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 transition-[background-color,transform] duration-300",
                matched ? "translate-x-1 bg-brand/20" : "bg-[#2C323C]",
                inView ? "animate-row-in" : "opacity-0",
              )}
              style={{ animationDelay: `${400 + index * 110}ms` }}
            >
              <span className="text-fg-subtle">{t("landing.modes.endpoints.if")}</span>
              {rule.condition}
              <span className="text-fg-subtle">→</span>
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 font-semibold transition-transform duration-300",
                  matched && "scale-110",
                  rule.status >= 500
                    ? "bg-danger/20 text-danger"
                    : rule.status >= 400
                      ? "bg-warning/20 text-warning"
                      : "bg-success/20 text-success",
                )}
              >
                {rule.status}
              </span>
              {rule.extra && <span className="text-fg-subtle">{rule.extra}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "Describe your data, or define each route by hand": the two ways of building. */
export function BuildModes() {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-12 lg:gap-14">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
        <h2 className="text-[clamp(36px,4.4vw,60px)] leading-[1.05] font-bold tracking-[-0.045em]">
          {t("landing.modes.title")}
          <br />
          <span className="text-fg-subtle">{t("landing.modes.titleSecondLine")}</span>
        </h2>
        <p className="max-w-2xl text-[17px] leading-relaxed text-fg-muted">
          {t("landing.modes.description")}
        </p>
      </div>

      <FrameDivider />

      <div className="relative grid gap-14 lg:grid-cols-2 lg:gap-16">
        {/* Same gap as the section's, so the line meets the rules above and below. */}
        <FrameColumnDivider gapClass="-inset-y-14" />
        <ModeCard
          id="recursos"
          label={t("landing.modes.resources.label")}
          inDevelopment
          title={t("landing.modes.resources.title")}
          highlight={t("landing.modes.resources.titleHighlight")}
          description={t("landing.modes.resources.description")}
        >
          <ResourcesVisual />
        </ModeCard>
        <ModeCard
          id="endpoints"
          label={t("landing.modes.endpoints.label")}
          title={t("landing.modes.endpoints.title")}
          highlight={t("landing.modes.endpoints.titleHighlight")}
          description={t("landing.modes.endpoints.description")}
        >
          <EndpointsVisual />
        </ModeCard>
      </div>
    </div>
  );
}
