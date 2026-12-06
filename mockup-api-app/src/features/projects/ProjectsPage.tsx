import { useDeferredValue, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import {
  IconPlus,
  IconSearch,
  IconViewGrid,
  IconViewList,
  IconSort,
  IconPulse,
  NavEndpoints,
  IllustrationFolder,
  IllustrationSearch,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogTrigger } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Kbd } from "@/components/ui/Kbd";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCurrentUser } from "@/features/auth/api";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import { useProjects, type ProjectSummary } from "./api";
import { ProjectFormDialog } from "./ProjectFormDialog";
import { ProjectCard } from "./ProjectCard";
import { ProjectRow } from "./ProjectRow";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const FILTERS = ["all", "active", "idle"] as const;
const SORTS = ["recent", "name", "endpoints"] as const;
const VIEWS = ["grid", "list"] as const;
type Filter = (typeof FILTERS)[number];
type Sort = (typeof SORTS)[number];

const pick = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** Filters by activity: "active" means touched in the last week, as on the folder cards. */
const matcher = (filter: Filter, now: number) => (project: ProjectSummary) => {
  const active = now - new Date(project.updatedAt).getTime() < WEEK_MS;
  return filter === "all" || (filter === "active") === active;
};

const COMPARE: Record<Sort, (a: ProjectSummary, b: ProjectSummary) => number> = {
  recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  name: (a, b) => a.name.localeCompare(b.name, "es"),
  endpoints: (a, b) => b.endpointCount - a.endpointCount,
};

/**
 * The signed-in user's projects: KPIs, filters, sorting, folder or list view, search and the
 * "new project" dialog. Filter, sort and view live in the URL, so they survive reloads and links.
 */
export function ProjectsPage() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const projects = useProjects();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const searchRef = useRef<HTMLInputElement>(null);
  // Read once: "this week" does not need to move while the page is open.
  const [now] = useState(() => Date.now());

  const filter = pick(FILTERS, params.get("filter"), "all");
  const sort = pick(SORTS, params.get("sort"), "recent");
  const view = pick(VIEWS, params.get("view"), "grid");
  // The "new project" dialog lives in the URL (?new=1), so the sidebar can open it too.
  const creating = params.get("new") === "1";
  const setParam = (key: string, value: string, fallback: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value === fallback) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
        return next;
      },
      { replace: true },
    );

  const setCreating = (open: boolean) => setParam("new", open ? "1" : "", "");

  // "/" jumps to the search, unless the user is already typing somewhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing =
        event.target instanceof Element &&
        event.target.closest("input, textarea, [contenteditable=true]");
      if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const all = projects.data?.content ?? [];
  const term = normalize(search.trim());
  const visible = all
    .filter(matcher(filter, now))
    .filter((project) => normalize(`${project.name} ${project.description ?? ""}`).includes(term))
    .toSorted(COMPARE[sort]);
  const endpointTotal = all.reduce((total, project) => total + project.endpointCount, 0);
  const activeThisWeek = all.filter(
    (project) => now - new Date(project.updatedAt).getTime() < WEEK_MS,
  ).length;

  const newButton = (
    <DialogTrigger className="group/new inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover sm:self-auto">
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("projects.new")}
    </DialogTrigger>
  );

  return (
    <Dialog open={creating} onOpenChange={setCreating}>
      <div className="relative">
        {/* Faint dot grid behind the heading, fading out, as in the landing. */}
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-6 -top-6 h-56 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px]"
        />
        <div className="relative mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-col gap-2">
            <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
              <span aria-hidden className="inline-flex gap-[3px]">
                <span className="size-1 rounded-full bg-brand" />
                <span className="size-1 rounded-full bg-brand/70" />
                <span className="size-1 rounded-full bg-brand/40" />
              </span>
              {t("projects.greeting", { name: user.name })}
            </span>
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("projects.title")}
            </h1>
            <p className="text-sm text-fg-muted">{t("projects.subtitle")}</p>
          </div>
          {all.length > 0 && (
            // At-a-glance figures, editorial style; advanced statistics will get their own page.
            <dl className="flex flex-wrap gap-2">
              {[
                { key: "projects" as const, value: all.length, icon: IconViewGrid },
                { key: "endpoints" as const, value: endpointTotal, icon: NavEndpoints },
                { key: "active" as const, value: activeThisWeek, icon: IconPulse },
              ].map(({ key, value, icon: Icon }) => (
                <div
                  key={key}
                  className="flex items-center gap-2 rounded-xl border border-line-strong px-3.5 py-2"
                >
                  <Icon className="size-[18px] text-brand" aria-hidden />
                  <span className="flex items-baseline gap-1.5">
                    <dt className="text-sm text-fg-muted">
                      {t(`projects.stats.${key}`, { count: value })}
                    </dt>
                    <dd className="order-first text-lg font-bold tabular-nums">{value}</dd>
                  </span>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {projects.isPending ? (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-[300px] rounded-2xl" />
            ))}
          </div>
        </div>
      ) : projects.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {projects.error instanceof ApiError && projects.error.is(NETWORK_ERROR)
              ? t("errors.network")
              : t("projects.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void projects.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong">
          <EmptyState
            icon={IllustrationFolder}
            title={t("projects.empty.title")}
            description={t("projects.empty.description")}
            action={newButton}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Toolbar: filters on the left; search, sort and view on the right. */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <fieldset className="flex flex-wrap gap-2">
              <legend className="sr-only">{t("projects.filters.label")}</legend>
              {FILTERS.map((option) => {
                const count = all.filter(matcher(option, now)).length;
                const selected = option === filter;
                return (
                  <label
                    key={option}
                    className={cn(
                      "flex h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors",
                      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                      selected
                        ? "border-fg bg-fg text-canvas"
                        : "border-line bg-surface text-fg hover:border-line-strong",
                    )}
                  >
                    <input
                      type="radio"
                      name="project-filter"
                      checked={selected}
                      onChange={() => setParam("filter", option, "all")}
                      className="sr-only"
                    />
                    {option !== "all" && (
                      <span
                        aria-hidden
                        className={cn(
                          "size-2 rounded-full",
                          option === "active" ? "bg-success" : "bg-fg-subtle",
                        )}
                      />
                    )}
                    {t(`projects.filters.${option}`)}
                    <span
                      className={cn("tabular-nums", selected ? "text-canvas/60" : "text-fg-subtle")}
                    >
                      {count}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="flex flex-wrap items-center gap-2">
              <div className="group/search relative min-w-0 flex-1 sm:w-64 sm:flex-none xl:w-80">
                <IconSearch
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-fg-subtle transition-colors group-focus-within/search:text-brand"
                />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("projects.search")}
                  aria-label={t("projects.search")}
                  className="h-11 w-full rounded-xl border border-line bg-surface pr-10 pl-10 text-[15px] transition-colors outline-none placeholder:text-fg-subtle hover:border-line-strong focus:border-brand"
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 transition-opacity group-focus-within/search:opacity-0">
                  <Kbd>/</Kbd>
                </span>
              </div>
              <div className="shrink-0">
                <Select
                  aria-label={t("projects.sort.label")}
                  value={sort}
                  onValueChange={(value) => setParam("sort", value, "recent")}
                  options={SORTS.map((option) => ({
                    value: option,
                    label: t(`projects.sort.${option}`),
                  }))}
                  size="lg"
                  variant="ghost"
                  leadingIcon={<IconSort className="size-[18px]" aria-hidden />}
                />
              </div>
              <fieldset className="flex h-11 gap-1 rounded-xl bg-subtle p-1">
                <legend className="sr-only">{t("projects.views.label")}</legend>
                {VIEWS.map((option) => {
                  const Icon = option === "grid" ? IconViewGrid : IconViewList;
                  const selected = option === view;
                  return (
                    <label
                      key={option}
                      title={t(`projects.views.${option}`)}
                      className={cn(
                        "grid w-9 cursor-pointer place-items-center rounded-lg transition-colors",
                        "has-focus-visible:outline-2 has-focus-visible:outline-brand",
                        selected
                          ? "bg-surface text-brand shadow-card"
                          : "text-fg-subtle hover:text-fg",
                      )}
                    >
                      <input
                        type="radio"
                        name="project-view"
                        checked={selected}
                        onChange={() => setParam("view", option, "grid")}
                        className="sr-only"
                      />
                      <Icon className="size-[18px]" aria-hidden />
                      <span className="sr-only">{t(`projects.views.${option}`)}</span>
                    </label>
                  );
                })}
              </fieldset>
              {newButton}
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={IllustrationSearch}
              title={t("projects.noResults.title")}
              description={
                term
                  ? t("projects.noResults.description", { query: search.trim() })
                  : t("projects.noResults.filtered")
              }
            />
          ) : view === "grid" ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-x-5 gap-y-7">
              {visible.map((project) => (
                <li key={project.id}>
                  <ProjectCard project={project} />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-3">
              {visible.map((project) => (
                <li key={project.id}>
                  <ProjectRow project={project} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {creating && <ProjectFormDialog />}
    </Dialog>
  );
}
