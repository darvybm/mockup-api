import type { ComponentType, ReactNode, SVGProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconCheck, IconChevronRight, IconClose } from "@/components/icons";
import type { EndpointSummary } from "@/features/endpoints/api";
import { METHOD_TEXT } from "@/features/endpoints/endpoint-styles";
import type { RequestLogSummary } from "@/features/inspector/api";
import { statusColor } from "@/features/inspector/inspector-format";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
const NUMBER = new Intl.NumberFormat("es");
const METHOD_COLORS = new Map<string, string>(Object.entries(METHOD_TEXT));

/** The surface of every card on the page: the app's soft shadow, a hairline in dark mode. */
export const SURFACE = "rounded-2xl bg-surface shadow-card";

/** A card with a title, something on its right and its content. */
export function Panel({
  title,
  hint,
  aside,
  className,
  children,
}: {
  title: string;
  hint?: string;
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn(SURFACE, "flex min-w-0 flex-col gap-4 p-5", className)}
    >
      <header className="flex min-h-7 flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint && <span className="text-sm text-fg-subtle">{hint}</span>}
        {aside && <div className="ml-auto flex items-center gap-3">{aside}</div>}
      </header>
      {children}
    </section>
  );
}

/**
 * One part of the project at a glance, the whole card a link to it: what it is, its figure,
 * a line of context and, at the bottom, a small picture of its activity.
 */
export function ModuleTile({
  icon: Glyph,
  title,
  value,
  hint,
  to,
  tone = "default",
  footer,
}: {
  icon: Icon;
  title: string;
  value: string;
  hint: ReactNode;
  to: string;
  tone?: "default" | "success" | "danger";
  footer?: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={cn(
        SURFACE,
        "group flex min-w-0 flex-col gap-4 p-5 transition-shadow hover:shadow-card-hover",
      )}
    >
      <span className="flex items-center gap-2.5 text-sm text-fg-muted">
        <Glyph className="size-[18px] text-fg-subtle" aria-hidden />
        <span className="flex-1">{title}</span>
        <IconChevronRight
          className="size-4 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      </span>
      <span className="flex flex-col gap-1">
        <span
          className={cn(
            "truncate text-2xl leading-tight font-bold tracking-tight tabular-nums",
            tone === "success" && "text-success",
            tone === "danger" && "text-danger",
          )}
        >
          {value}
        </span>
        <span className="flex min-w-0 items-center gap-1.5 truncate text-sm text-fg-muted">
          {hint}
        </span>
      </span>
      {footer && <span className="mt-auto">{footer}</span>}
    </Link>
  );
}

/** Small bars of what happened per hour, for the bottom of a tile. */
export function HourBars({
  values,
  failed,
  label,
}: {
  values: number[];
  failed?: number[];
  label: string;
}) {
  const most = Math.max(1, ...values.map((value, index) => value + (failed?.[index] ?? 0)));
  return (
    <span className="flex h-7 items-end gap-[3px]">
      <span className="sr-only">{label}</span>
      {values.map((value, index) => {
        const bad = failed?.[index] ?? 0;
        const total = value + bad;
        return (
          <span
            // oxlint-disable-next-line react/no-array-index-key -- one bar per hour, in order
            key={index}
            className="flex flex-1 flex-col justify-end overflow-hidden rounded-[2px] bg-subtle"
            style={{ height: "100%" }}
          >
            {bad > 0 && <span className="bg-danger" style={{ height: `${(bad / most) * 100}%` }} />}
            {total > 0 && (
              <span className="bg-brand/70" style={{ height: `${(value / most) * 100}%` }} />
            )}
          </span>
        );
      })}
    </span>
  );
}

/** The last requests the mock answered, newest first, as the inspector lists them. */
export function RecentRequests({ base, logs }: { base: string; logs: RequestLogSummary[] }) {
  const { t, i18n } = useTranslation();
  return (
    <Panel
      title={t("overview.requests.title")}
      aside={
        <Link
          to={`${base}/inspector`}
          className="inline-flex items-center gap-1 text-sm text-fg-muted hover:text-fg"
        >
          {t("overview.requests.all")}
          <IconChevronRight className="size-4" aria-hidden />
        </Link>
      }
    >
      {logs.length === 0 ? (
        <p className="grid flex-1 place-items-center py-8 text-center text-sm text-fg-subtle">
          {t("overview.requests.empty")}
        </p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {logs.map((log) => (
            <li
              key={log.id}
              className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-subtle/60"
            >
              <span
                className={cn(
                  "w-12 shrink-0 font-mono text-[11px] font-semibold",
                  METHOD_COLORS.get(log.method) ?? "text-fg-muted",
                )}
              >
                {log.method}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-fg">
                {log.path}
              </span>
              <span
                className={cn("shrink-0 font-mono text-xs font-semibold", statusColor(log.status))}
              >
                {log.status}
              </span>
              <span className="w-14 shrink-0 text-right text-xs text-fg-subtle tabular-nums">
                {NUMBER.format(log.durationMs)} ms
              </span>
              <span className="hidden w-24 shrink-0 text-right text-xs text-fg-subtle sm:block">
                {relativeTime(log.handledAt, i18n.language)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The endpoints that got the most requests in the last days, with a bar each. */
export function TopEndpoints({
  base,
  ranked,
}: {
  base: string;
  ranked: { endpoint: EndpointSummary; requests: number }[];
}) {
  const { t } = useTranslation();
  const most = Math.max(1, ...ranked.map((entry) => entry.requests));
  return (
    <Panel title={t("overview.top.title")} hint={t("overview.top.hint")}>
      {ranked.length === 0 ? (
        <p className="py-8 text-center text-sm text-fg-subtle">{t("overview.top.empty")}</p>
      ) : (
        <ol className="flex flex-col gap-3.5">
          {ranked.map(({ endpoint, requests }) => (
            <li key={endpoint.id}>
              <Link to={`${base}/endpoints/${endpoint.id}`} className="group flex flex-col gap-1.5">
                <span className="flex items-baseline gap-2 text-sm">
                  <span
                    className={cn(
                      "w-12 shrink-0 font-mono text-[11px] font-semibold",
                      METHOD_TEXT[endpoint.method],
                    )}
                  >
                    {endpoint.method}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-fg group-hover:underline">
                    {endpoint.pathTemplate}
                  </span>
                  <span className="shrink-0 text-xs text-fg-subtle tabular-nums">
                    {NUMBER.format(requests)}
                  </span>
                </span>
                <span className="ml-14 h-1 overflow-hidden rounded-full bg-subtle">
                  <span
                    className="block h-full rounded-full bg-brand/60 transition-colors group-hover:bg-brand"
                    style={{ width: `${(requests / most) * 100}%` }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

export interface Step {
  key: "resource" | "request" | "stream" | "webhook" | "docs";
  icon: Icon;
  done: boolean;
  to: string;
}

/** How many steps are done, as a ring that fills. */
function ProgressRing({ done, total }: { done: number; total: number }) {
  const { t } = useTranslation();
  const radius = 17;
  const length = 2 * Math.PI * radius;
  return (
    <span className="relative grid size-11 shrink-0 place-items-center">
      <span className="sr-only">{t("overview.steps.ring", { done, total })}</span>
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 size-full -rotate-90">
        <circle cx="20" cy="20" r={radius} fill="none" strokeWidth="3" className="stroke-subtle" />
        <circle
          cx="20"
          cy="20"
          r={radius}
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - done / total)}
          className="stroke-brand transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span aria-hidden className="text-xs font-semibold tabular-nums">
        {done}/{total}
      </span>
    </span>
  );
}

/** While the project is new: how far it is and the next thing to do, in one quiet line. */
export function NextStep({ steps, onHide }: { steps: Step[]; onHide: () => void }) {
  const { t } = useTranslation();
  const next = steps.find((step) => !step.done);
  if (!next) return null;
  const done = steps.filter((step) => step.done).length;
  return (
    <div className={cn(SURFACE, "flex items-center gap-4 py-3 pr-3 pl-4")}>
      <ProgressRing done={done} total={steps.length} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="line-clamp-2 text-sm font-medium sm:truncate">
          {t("overview.steps.next", { title: t(`overview.steps.items.${next.key}.title`) })}
        </p>
        <p className="truncate text-sm text-fg-muted max-sm:hidden">
          {t(`overview.steps.items.${next.key}.description`)}
        </p>
      </div>
      <Link
        to={next.to}
        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-3 text-sm font-medium text-brand-text transition-colors hover:bg-brand/8"
      >
        {t("overview.steps.start")}
        <IconChevronRight className="size-4" aria-hidden />
      </Link>
      <button
        type="button"
        onClick={onHide}
        aria-label={t("overview.steps.hide")}
        className="grid size-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
      >
        <IconClose className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/**
 * A new project's welcome, laid on the page without a card: what this is on the left, the first
 * steps on the right as a list split by hairlines, each leading to where it is done.
 */
export function Welcome({ steps }: { steps: Step[] }) {
  const { t } = useTranslation();
  const next = steps.find((step) => !step.done)?.key;
  const done = steps.filter((step) => step.done).length;
  return (
    <section
      aria-labelledby="welcome-title"
      className="grid gap-10 pt-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-16"
    >
      <div className="flex flex-col gap-4">
        <h2 id="welcome-title" className="text-[28px] leading-tight font-bold tracking-tight">
          {t("overview.empty.title")}
        </h2>
        <p className="max-w-md leading-relaxed text-fg-muted">{t("overview.empty.description")}</p>
        <div className="mt-2 flex items-center gap-3 text-sm text-fg-muted tabular-nums">
          <span className="h-1 w-32 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-brand transition-[width] duration-500"
              style={{ width: `${(done / steps.length) * 100}%` }}
            />
          </span>
          {t("overview.steps.ring", { done, total: steps.length })}
        </div>
      </div>
      <ol className="flex flex-col divide-y divide-line border-y border-line">
        {steps.map((step, index) => {
          const Glyph = step.icon;
          const current = step.key === next;
          return (
            <li key={step.key}>
              <Link to={step.to} className="group flex items-center gap-4 py-4">
                <span className="w-5 shrink-0 text-sm text-fg-subtle tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                    step.done
                      ? "text-success"
                      : current
                        ? "bg-brand text-brand-fg"
                        : "text-fg-muted group-hover:text-fg",
                  )}
                >
                  {step.done ? (
                    <IconCheck className="size-5" aria-hidden />
                  ) : (
                    <Glyph className="size-5" aria-hidden />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span
                    className={cn(
                      "text-[15px] font-medium transition-colors",
                      step.done
                        ? "text-fg-subtle line-through"
                        : "text-fg group-hover:text-brand-text",
                    )}
                  >
                    {t(`overview.steps.items.${step.key}.title`)}
                  </span>
                  <span className="text-sm text-fg-muted">
                    {t(`overview.steps.items.${step.key}.description`)}
                  </span>
                </span>
                <IconChevronRight
                  className="size-4 shrink-0 text-fg-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
                  aria-hidden
                />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * Shares of a whole as one bar split in segments, each with a tooltip: records per resource,
 * events per stream. Paused parts show gray.
 */
export function ShareBar({
  parts,
  label,
}: {
  parts: { key: string; name: string; value: number; muted?: boolean }[];
  label: string;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total <= 0) return null;
  const shades = ["bg-brand", "bg-brand/70", "bg-brand/45", "bg-brand/30", "bg-brand/20"];
  return (
    <span className="flex h-7 flex-col justify-end">
      <span className="sr-only">{label}</span>
      <span aria-hidden className="flex h-2 gap-[3px] overflow-hidden rounded-full">
        {parts
          .filter((part) => part.value > 0)
          .toSorted((a, b) => b.value - a.value)
          .map((part, index) => (
            <span
              key={part.key}
              title={`${part.name}: ${NUMBER.format(part.value)}`}
              className={cn(
                "h-full min-w-1 rounded-full",
                part.muted ? "bg-fg-subtle/30" : (shades[index] ?? "bg-brand/15"),
              )}
              style={{ flexGrow: part.value }}
            />
          ))}
      </span>
    </span>
  );
}
