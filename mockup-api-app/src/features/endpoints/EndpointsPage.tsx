import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams, useSearchParams } from "react-router";

import {
  IconChevronDown,
  IconPlus,
  IconSearch,
  IconSort,
  IconStartImport,
  IllustrationRoute,
  IllustrationSearch,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { InDevelopment } from "@/features/landing/InDevelopment";
import { mockBaseUrl, useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { HTTP_METHODS, useEndpoints, type EndpointSummary, type HttpMethod } from "./api";
import { EndpointRow } from "./EndpointRow";
import { useProjectUsage } from "./usage";
import { NewEndpointDialog } from "./NewEndpointDialog";
import { METHOD_SOFT } from "./endpoint-styles";

const STATUSES = ["all", "enabled", "disabled", "expired"] as const;
const SORTS = ["path", "recent", "name"] as const;
type Status = (typeof STATUSES)[number];
type Sort = (typeof SORTS)[number];

const IMPORTS = ["openapi", "postman", "curl"] as const;

const pick = <T extends string>(options: readonly T[], value: string | null, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/** "/pokemon/{id}/evolutions" belongs to the "/pokemon" resource. */
const resourceOf = (path: string) => `/${path.split("/")[1] ?? ""}`;

const COMPARE: Record<Sort, (a: EndpointSummary, b: EndpointSummary) => number> = {
  path: (a, b) => a.pathTemplate.localeCompare(b.pathTemplate) || a.method.localeCompare(b.method),
  recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  name: (a, b) => a.name.localeCompare(b.name, "es"),
};

/**
 * A project's endpoints: create or import, search, filter by status and method, and quick
 * actions on each one. Endpoints are grouped by resource (their first path segment).
 */
export function EndpointsPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const project = useProject(projectId);
  const usage = useProjectUsage(projectId);
  const endpoints = useEndpoints(projectId);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  // Read once: whether an endpoint has expired does not need to tick while the page is open.
  const [now] = useState(() => Date.now());

  const status = pick(STATUSES, params.get("status"), "all");
  const sort = pick(SORTS, params.get("sort"), "path");
  const methods = (params.get("method") ?? "")
    .split(",")
    .filter((value): value is HttpMethod => HTTP_METHODS.some((method) => method === value));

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
  // The "new endpoint" dialog lives in the URL (?new=1), like the projects one.
  const creating = params.get("new") === "1";
  const toggleMethod = (method: HttpMethod) => {
    const next = methods.includes(method)
      ? methods.filter((value) => value !== method)
      : [...methods, method];
    setParam("method", next.join(","), "");
  };

  const isExpired = (endpoint: EndpointSummary) =>
    endpoint.expiresAt !== null && new Date(endpoint.expiresAt).getTime() <= now;
  const matchesStatus = (endpoint: EndpointSummary, option: Status) =>
    option === "all" ||
    (option === "expired"
      ? isExpired(endpoint)
      : option === "enabled"
        ? endpoint.enabled && !isExpired(endpoint)
        : !endpoint.enabled);

  const all = endpoints.data?.content ?? [];
  const term = normalize(search.trim());
  const visible = all
    .filter((endpoint) => matchesStatus(endpoint, status))
    .filter((endpoint) => methods.length === 0 || methods.includes(endpoint.method))
    .filter((endpoint) => normalize(`${endpoint.pathTemplate} ${endpoint.name}`).includes(term))
    .toSorted(COMPARE[sort]);

  // Grouped by resource when sorted by path; other orders read better as one list.
  const groups: Array<[resource: string, items: EndpointSummary[]]> = [];
  if (sort === "path") {
    for (const endpoint of visible) {
      const resource = resourceOf(endpoint.pathTemplate);
      const group = groups.find(([name]) => name === resource);
      if (group) {
        group[1].push(endpoint);
      } else {
        groups.push([resource, [endpoint]]);
      }
    }
  } else {
    groups.push(["", visible]);
  }

  const publicId = project.data?.publicId ?? "";
  const newButton = (
    <button
      type="button"
      onClick={() => setParam("new", "1", "")}
      className="group/new inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
    >
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("endpoints.new")}
    </button>
  );
  const importMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line-strong px-4 text-[15px] font-medium text-fg transition-colors hover:bg-subtle data-[state=open]:bg-subtle">
        <IconStartImport className="size-[18px]" aria-hidden />
        {t("endpoints.import.label")}
        <IconChevronDown className="size-4 text-fg-subtle" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{t("endpoints.import.from")}</DropdownMenuLabel>
        {IMPORTS.map((source) => (
          <DropdownMenuItem key={source} disabled>
            <span className="flex-1">{t(`endpoints.import.${source}`)}</span>
            <InDevelopment />
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-6 -top-6 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex min-w-0 flex-col gap-2">
            <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
              <span aria-hidden className="inline-flex gap-[3px]">
                <span className="size-1 rounded-full bg-brand" />
                <span className="size-1 rounded-full bg-brand/70" />
                <span className="size-1 rounded-full bg-brand/40" />
              </span>
              {project.data?.name ?? "…"}
            </span>
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("endpoints.title")}
            </h1>
            {publicId && (
              <p className="flex items-center gap-1 font-mono text-sm text-fg-muted">
                <span className="truncate">
                  {mockBaseUrl(publicId).replace(/^https?:\/\//, "")}
                </span>
                <CopyButton value={mockBaseUrl(publicId)} label={t("nav.copyMockUrl")} />
              </p>
            )}
          </div>
          {all.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {importMenu}
              {newButton}
            </div>
          )}
        </div>
      </div>

      {endpoints.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-2xl" />
        </div>
      ) : endpoints.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("endpoints.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void endpoints.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong">
          <EmptyState
            icon={IllustrationRoute}
            title={t("endpoints.empty.title")}
            description={t("endpoints.empty.description")}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {newButton}
                {importMenu}
              </div>
            }
          />
        </div>
      ) : (
        <>
          {/* Toolbar: status filters and search on top; method filters and sort below. */}
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <fieldset className="flex flex-wrap gap-2">
                <legend className="sr-only">{t("endpoints.filters.status")}</legend>
                {STATUSES.map((option) => {
                  const selected = option === status;
                  const count = all.filter((endpoint) => matchesStatus(endpoint, option)).length;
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
                        name="endpoint-status"
                        checked={selected}
                        onChange={() => setParam("status", option, "all")}
                        className="sr-only"
                      />
                      {option !== "all" && (
                        <span
                          aria-hidden
                          className={cn(
                            "size-2 rounded-full",
                            option === "enabled"
                              ? "bg-success"
                              : option === "expired"
                                ? "bg-danger"
                                : "bg-fg-subtle",
                          )}
                        />
                      )}
                      {t(`endpoints.status.${option}`)}
                      <span
                        className={cn(
                          "tabular-nums",
                          selected ? "text-canvas/60" : "text-fg-subtle",
                        )}
                      >
                        {count}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
              <div className="group/search relative min-w-0 lg:w-80">
                <IconSearch
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-fg-subtle transition-colors group-focus-within/search:text-brand"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("endpoints.search")}
                  aria-label={t("endpoints.search")}
                  className="h-11 w-full rounded-xl border border-line bg-surface pr-3 pl-10 text-[15px] transition-colors outline-none placeholder:text-fg-subtle hover:border-line-strong focus:border-brand"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <fieldset className="flex flex-wrap gap-1.5">
                <legend className="sr-only">{t("endpoints.filters.methods")}</legend>
                {HTTP_METHODS.map((method) => {
                  const selected = methods.includes(method);
                  return (
                    <label
                      key={method}
                      className={cn(
                        "flex h-9 items-center rounded-lg border px-3 font-mono text-xs font-semibold transition-colors",
                        "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                        selected
                          ? cn("border-transparent", METHOD_SOFT[method])
                          : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleMethod(method)}
                        className="sr-only"
                      />
                      {method}
                    </label>
                  );
                })}
              </fieldset>
              <Select
                aria-label={t("endpoints.sort.label")}
                value={sort}
                onValueChange={(value) => setParam("sort", value, "path")}
                options={SORTS.map((option) => ({
                  value: option,
                  label: t(`endpoints.sort.${option}`),
                }))}
                variant="ghost"
                leadingIcon={<IconSort className="size-[18px]" aria-hidden />}
              />
            </div>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              icon={IllustrationSearch}
              title={t("endpoints.noResults.title")}
              description={t("endpoints.noResults.description")}
            />
          ) : (
            <div className="flex flex-col gap-7">
              {groups.map(([resource, items]) => (
                <section key={resource || "all"} className="flex flex-col gap-3">
                  {resource && (
                    <h2 className="flex items-baseline gap-2.5 px-1">
                      <span className="font-mono text-lg font-semibold tracking-tight text-fg">
                        {resource}
                      </span>
                      <span className="text-sm text-fg-subtle">
                        {t("endpoints.groupCount", { count: items.length })}
                      </span>
                    </h2>
                  )}
                  <ul className="flex flex-col gap-2">
                    {items.map((endpoint) => (
                      <li key={endpoint.id}>
                        <EndpointRow
                          endpoint={endpoint}
                          projectId={projectId}
                          publicId={publicId}
                          auth={project.data?.auth}
                          usage={usage.data?.byEndpoint.get(endpoint.id)}
                          usageDays={usage.data?.days ?? []}
                          expired={isExpired(endpoint)}
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
      <Dialog open={creating} onOpenChange={(open) => setParam("new", open ? "1" : "", "")}>
        {creating && publicId && (
          <NewEndpointDialog
            projectId={projectId}
            publicId={publicId}
            projectAuthType={project.data?.auth.type ?? "NONE"}
          />
        )}
      </Dialog>
    </div>
  );
}
