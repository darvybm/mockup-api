import { Popover } from "radix-ui";
import { useTranslation } from "react-i18next";

import { IconFilter } from "@/components/icons";
import { Select } from "@/components/ui/Select";
import { useEndpoint, useEndpoints } from "@/features/endpoints/api";
import { cn } from "@/lib/cn";

import {
  endpointLabel,
  panelFilterCount,
  UNMATCHED,
  type InspectorFilters,
} from "./inspector-filters";

const ANY = "ANY";

const dateInput =
  "h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm transition-colors outline-none hover:border-line-strong focus:border-brand";

/** The "Filtros" button and its panel: endpoint, response and a custom time range. */
export function FiltersPanel({
  projectId,
  filters,
  onChange,
  open,
  onOpenChange,
}: {
  projectId: string;
  filters: InspectorFilters;
  onChange: (filters: InspectorFilters) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const endpoints = useEndpoints(projectId);
  const specific =
    filters.endpointId !== null && filters.endpointId !== UNMATCHED
      ? filters.endpointId
      : undefined;
  const endpoint = useEndpoint(projectId, specific);
  const count = panelFilterCount(filters);

  const setRange = (patch: Pick<InspectorFilters, "from"> | Pick<InspectorFilters, "to">) => {
    const next = { ...filters, ...patch };
    onChange({ ...next, range: next.from || next.to ? "custom" : "all" });
  };

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        className={cn(
          "inline-flex h-9 items-center gap-2 rounded-lg border bg-surface px-3 text-sm font-medium transition-colors hover:border-line-strong data-[state=open]:border-line-strong",
          count > 0 ? "border-fg text-fg" : "border-line text-fg-muted hover:text-fg",
        )}
      >
        <IconFilter className="size-4" aria-hidden />
        {t("inspector.filters.button")}
        {count > 0 && (
          <span className="rounded-full bg-fg px-1.5 text-xs text-canvas tabular-nums">
            {count}
          </span>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={8}
          className="z-50 flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-4 rounded-xl border border-line bg-surface p-4 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("inspector.filters.endpoint")}
            <Select
              value={filters.endpointId ?? ANY}
              onValueChange={(value) =>
                onChange({
                  ...filters,
                  endpointId: value === ANY ? null : value,
                  responseId: null,
                })
              }
              options={[
                { value: ANY, label: t("inspector.filters.anyEndpoint") },
                { value: UNMATCHED, label: t("inspector.filters.unmatched") },
                ...(endpoints.data?.content ?? []).map((item) => ({
                  value: item.id,
                  label: endpointLabel(item),
                })),
              ]}
              aria-label={t("inspector.filters.endpoint")}
              size="sm"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t("inspector.filters.response")}
            <Select
              value={filters.responseId ?? ANY}
              onValueChange={(value) =>
                onChange({ ...filters, responseId: value === ANY ? null : value })
              }
              options={[
                { value: ANY, label: t("inspector.filters.anyResponse") },
                ...(endpoint.data?.responses ?? []).map((response) => ({
                  value: response.id,
                  label: response.name,
                })),
              ]}
              aria-label={t("inspector.filters.response")}
              disabled={!specific}
              size="sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("inspector.filters.from")}
              <input
                type="datetime-local"
                value={filters.from}
                onChange={(event) => setRange({ from: event.target.value })}
                className={dateInput}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("inspector.filters.to")}
              <input
                type="datetime-local"
                value={filters.to}
                onChange={(event) => setRange({ to: event.target.value })}
                className={dateInput}
              />
            </label>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
