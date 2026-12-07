import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router";

import {
  IconChevronUp,
  IconClose,
  IconDelete,
  IconPause,
  IconPlay,
  IllustrationSearch,
  NavInspector,
} from "@/components/icons";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterChip } from "@/components/ui/FilterChip";
import { FilterPills } from "@/components/ui/FilterPills";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { HTTP_METHODS, useEndpoint, useEndpoints } from "@/features/endpoints/api";
import { useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";
import { useReducedMotion } from "@/lib/use-reduced-motion";

import {
  useClearRequestLogs,
  useInspectorStream,
  useRequestLogs,
  type RequestLogSummary,
  type StreamState,
} from "./api";
import { FiltersPanel } from "./FiltersPanel";
import {
  endpointLabel,
  NO_FILTERS,
  TIME_RANGES,
  timelineWindow,
  toLocalInput,
  UNMATCHED,
  type InspectorFilters,
  type TimeRange,
} from "./inspector-filters";
import {
  CLIENT_ERROR_FILL,
  inStatusClass,
  SERVER_ERROR_FILL,
  STATUS_CLASSES,
  type StatusClass,
} from "./inspector-format";
import { RequestDetail } from "./RequestDetail";
import { RequestList } from "./RequestList";
import { RequestTimeline } from "./RequestTimeline";

const ALL = "ALL";

/** Cards rendered at first; more on demand. */
const PAGE_SIZE = 100;
/** Scrolled this far down, the list stops taking new requests at the top. */
const HOLD_OFFSET_PX = 240;

const NO_FRESH: ReadonlySet<string> = new Set();

const STATUS_DOT: Record<Exclude<StatusClass, "all">, string> = {
  "2xx": "bg-success",
  "3xx": "bg-fg-subtle",
  "4xx": CLIENT_ERROR_FILL,
  "5xx": SERVER_ERROR_FILL,
};

const STATE_DOT: Record<StreamState | "paused", string> = {
  live: "bg-success",
  connecting: "bg-warning",
  offline: "bg-danger",
  paused: "bg-fg-subtle",
};

/** Placed under the list: nearing it shows the next page, so the list grows as it scrolls. */
function MoreOnScroll({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reach = useRef(onReach);
  useEffect(() => {
    reach.current = onReach;
  });
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) reach.current();
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return <div ref={ref} aria-hidden className="h-px" />;
}

/** A custom range for its chip: "7 dic, 10:22 – 10:29", the day only once when it is the same. */
function rangeLabel(from: string, to: string, language: string) {
  const day = (value: string) =>
    new Date(value).toLocaleDateString(language, { day: "numeric", month: "short" });
  const hour = (value: string) =>
    new Date(value).toLocaleTimeString(language, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  const full = (value: string) => (value ? `${day(value)}, ${hour(value)}` : "…");
  if (from && to && day(from) === day(to)) return `${full(from)} – ${hour(to)}`;
  return `${full(from)} – ${full(to)}`;
}

/** The timeline's clock: it moves on while the page is open, without rendering every second. */
function useNow(everyMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** The search runs on the server, once typing stops. */
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * The requests that reach the project's mock API, live: the list on the left and the selected
 * one on the right. Pausing freezes the list while new requests keep arriving behind it.
 */
export function InspectorPage() {
  const { t, i18n } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);
  const [search, setSearch] = useState("");
  const [panelFilters, setPanelFilters] = useState<InspectorFilters>(NO_FILTERS);
  const [panelOpen, setPanelOpen] = useState(false);
  const text = useDebounced(search, 300);
  const filters: InspectorFilters = { ...panelFilters, text };
  const logs = useRequestLogs(projectId, filters);
  const endpoints = useEndpoints(projectId);
  const filteredEndpoint = endpoints.data?.content.find(
    (item) => item.id === panelFilters.endpointId,
  );
  const filteredEndpointDetail = useEndpoint(projectId, filteredEndpoint?.id);
  const stream = useInspectorStream(projectId);
  const clear = useClearRequestLogs(projectId);
  const [frozen, setFrozen] = useState<RequestLogSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [method, setMethod] = useState<string>(ALL);
  const [statusClass, setStatusClass] = useState<StatusClass>("all");

  const [held, setHeld] = useState<RequestLogSummary[] | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const reducedMotion = useReducedMotion();
  const now = useNow(10_000);

  const live = logs.data ?? [];
  const liveRef = useRef(live);
  useEffect(() => {
    liveRef.current = live;
  });
  // While reading further down, new requests wait above instead of pushing the list.
  useEffect(() => {
    const onScroll = () => {
      const away = window.scrollY > HOLD_OFFSET_PX;
      setHeld((current) => (away ? (current ?? liveRef.current) : null));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const snapshot = frozen ?? held;
  const shown = snapshot ?? live;
  const shownIds = new Set(shown.map((item) => item.id));
  const pending = snapshot ? live.filter((item) => !shownIds.has(item.id)) : [];
  const visible = shown.filter(
    (item) => (method === ALL || item.method === method) && inStatusClass(item.status, statusClass),
  );
  const filtered =
    text.trim() !== "" ||
    method !== ALL ||
    statusClass !== "all" ||
    panelFilters.range !== "all" ||
    panelFilters.endpointId !== null;
  const set = (patch: Partial<InspectorFilters>) =>
    setPanelFilters((current) => ({ ...current, ...patch }));
  const chips = [
    panelFilters.range !== "all" && {
      key: "range",
      name: t("inspector.filters.time"),
      label:
        panelFilters.range === "custom"
          ? rangeLabel(panelFilters.from, panelFilters.to, i18n.language)
          : t(`inspector.ranges.${panelFilters.range}`),
      remove: () => set({ range: "all", from: "", to: "" }),
    },
    method !== ALL && {
      key: "method",
      name: t("inspector.method"),
      label: method,
      remove: () => setMethod(ALL),
    },
    panelFilters.endpointId !== null && {
      key: "endpoint",
      name: t("inspector.filters.endpoint"),
      label:
        panelFilters.endpointId === UNMATCHED
          ? t("inspector.filters.unmatched")
          : filteredEndpoint
            ? endpointLabel(filteredEndpoint)
            : t("inspector.filters.endpoint"),
      remove: () => set({ endpointId: null, responseId: null }),
    },
    panelFilters.responseId !== null && {
      key: "response",
      name: t("inspector.filters.response"),
      label:
        filteredEndpointDetail.data?.responses.find((item) => item.id === panelFilters.responseId)
          ?.name ?? t("inspector.filters.response"),
      remove: () => set({ responseId: null }),
    },
  ].filter((chip) => chip !== false);
  const state = frozen ? "paused" : stream.state;
  const span = timelineWindow(
    panelFilters,
    visible.map((item) => item.handledAt),
    // Live requests may be newer than the clock's last tick.
    Math.max(now, ...visible.slice(0, 1).map((item) => Date.parse(item.handledAt))),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
            <span aria-hidden className="inline-flex gap-[3px]">
              <span className="size-1 rounded-full bg-brand" />
              <span className="size-1 rounded-full bg-brand/70" />
              <span className="size-1 rounded-full bg-brand/40" />
            </span>
            {project.data?.name ?? "…"}
          </span>
          <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
            {t("nav.inspector")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="mr-2 inline-flex items-center gap-2 text-sm text-fg-muted">
            <span aria-hidden className={cn("size-2 rounded-full", STATE_DOT[state])} />
            {t(`inspector.state.${state}`)}
          </span>
          <button
            type="button"
            onClick={() => setFrozen(frozen ? null : live)}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm font-medium transition-colors hover:bg-subtle"
          >
            {frozen ? (
              <IconPlay className="size-4" aria-hidden />
            ) : (
              <IconPause className="size-4" aria-hidden />
            )}
            {frozen ? t("inspector.resume") : t("inspector.pause")}
            {pending.length > 0 && (
              <span className="rounded-full bg-brand px-1.5 text-xs text-brand-fg tabular-nums">
                {pending.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              clear.mutate(undefined, {
                onSuccess: () => {
                  setSelected(null);
                  setFrozen((current) => (current ? [] : null));
                },
              })
            }
            disabled={live.length === 0 || clear.isPending}
            className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-danger disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-fg-muted"
          >
            <IconDelete className="size-4" aria-hidden />
            {t("inspector.clear")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search}
          onChange={setSearch}
          label={t("inspector.search")}
          size="sm"
          className="w-full sm:w-72"
        />
        <Select
          value={method}
          onValueChange={setMethod}
          options={[
            { value: ALL, label: t("inspector.allMethods") },
            ...HTTP_METHODS.map((option) => ({ value: option, label: option })),
          ]}
          aria-label={t("inspector.method")}
          size="sm"
          className="w-44"
        />
        <Select
          value={panelFilters.range}
          onValueChange={(range: TimeRange) => {
            if (range === "custom") {
              set({ range: panelFilters.from || panelFilters.to ? "custom" : "all" });
              setPanelOpen(true);
            } else {
              set({ range, from: "", to: "" });
            }
          }}
          options={TIME_RANGES.map((option) => ({
            value: option,
            label: t(`inspector.ranges.${option}`),
          }))}
          aria-label={t("inspector.filters.time")}
          size="sm"
          className="w-44"
        />
        <FiltersPanel
          projectId={projectId}
          filters={filters}
          onChange={(next) => setPanelFilters({ ...next, text: "" })}
          open={panelOpen}
          onOpenChange={setPanelOpen}
        />
        <FilterPills
          size="sm"
          legend={t("inspector.status")}
          name="inspector-status"
          value={statusClass}
          onChange={setStatusClass}
          options={STATUS_CLASSES.map((option) => ({
            value: option,
            label: option === "all" ? t("inspector.allStatuses") : option,
            dot: option === "all" ? undefined : STATUS_DOT[option],
            count: shown.filter((item) => inStatusClass(item.status, option)).length,
          }))}
        />
      </div>

      {chips.length > 0 && (
        <div className="-mt-3 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <FilterChip
              key={chip.key}
              name={chip.name}
              label={chip.label}
              removeLabel={t("inspector.filters.remove", { filter: chip.label })}
              onRemove={chip.remove}
            />
          ))}
          <button
            type="button"
            onClick={() => {
              setPanelFilters(NO_FILTERS);
              setMethod(ALL);
            }}
            className="ml-1 text-xs font-medium text-fg-subtle transition-colors hover:text-fg"
          >
            {t("inspector.filters.clear")}
          </button>
        </div>
      )}

      {shown.length === 0 && !filtered ? (
        <div className="flex flex-col items-center gap-2 py-24 text-center">
          <p className="inline-flex items-center gap-2.5 text-[15px] text-fg-muted">
            <NavInspector className="size-5 text-fg-subtle" aria-hidden />
            {t("inspector.listening")}
            <span className="font-mono text-fg">/m/{project.data?.publicId ?? "…"}</span>
          </p>
          <Link
            to={`/app/projects/${projectId}/console`}
            className="text-sm font-medium text-brand-text hover:underline"
          >
            {t("inspector.tryConsole")}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {visible.length > 0 && (
            <RequestTimeline
              requests={visible}
              from={span.from}
              to={span.to}
              onSelect={(from, to) =>
                set({
                  range: "custom",
                  from: toLocalInput(from),
                  to: toLocalInput(Math.ceil(to / 60_000) * 60_000),
                })
              }
            />
          )}
          <div className="min-w-0">
            {visible.length === 0 ? (
              <EmptyState icon={IllustrationSearch} title={t("inspector.noMatches")} />
            ) : (
              <>
                {held && !frozen && pending.length > 0 && (
                  <div className="pointer-events-none sticky top-20 z-10 -mb-9 flex justify-center">
                    <button
                      type="button"
                      onClick={() =>
                        window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" })
                      }
                      className="pointer-events-auto inline-flex h-9 items-center gap-2 rounded-full bg-fg px-4 text-sm font-medium text-canvas shadow-overlay transition-opacity hover:opacity-90"
                    >
                      <IconChevronUp className="size-4" aria-hidden />
                      {t("inspector.newRequests", { count: pending.length })}
                    </button>
                  </div>
                )}
                <RequestList
                  requests={visible.slice(0, limit)}
                  selected={selected}
                  onSelect={setSelected}
                  fresh={snapshot || reducedMotion ? NO_FRESH : stream.fresh}
                />
                {visible.length > limit ? (
                  <MoreOnScroll
                    key={limit}
                    onReach={() => setLimit((current) => current + PAGE_SIZE)}
                  />
                ) : (
                  visible.length > PAGE_SIZE && (
                    <p className="flex items-center gap-4 pt-6 text-xs text-fg-subtle tabular-nums before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
                      {t("inspector.listEnd", { count: visible.length })}
                    </p>
                  )
                )}
              </>
            )}
          </div>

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
                    {t("inspector.detail")}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="sr-only">
                    {t("inspector.detail")}
                  </DialogPrimitive.Description>
                  <DialogPrimitive.Close
                    aria-label={t("common.close")}
                    className="grid size-8 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                  >
                    <IconClose className="size-4" aria-hidden />
                  </DialogPrimitive.Close>
                </div>
                {selected && (
                  <RequestDetail key={selected} projectId={projectId} logId={selected} />
                )}
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </div>
      )}
    </div>
  );
}
