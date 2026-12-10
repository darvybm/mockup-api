import { Popover } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconChevronDown, IconSearch } from "@/components/icons";
import type { EndpointSummary } from "@/features/endpoints/api";
import { METHOD_TEXT } from "@/features/endpoints/endpoint-styles";
import { PathTemplate } from "@/features/endpoints/PathTemplate";
import { cn } from "@/lib/cn";

/** "/pokemon/{id}/moves" belongs to the "pokemon" resource. */
const resourceOf = (path: string) => path.split("/")[1] || "/";

/** A menu in the URL bar with the project's endpoints by resource, to start from one. */
export function EndpointPicker({
  endpoints,
  onPick,
}: {
  endpoints: EndpointSummary[];
  onPick: (endpoint: EndpointSummary) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();

  const groups = new Map<string, EndpointSummary[]>();
  for (const endpoint of endpoints) {
    const matches =
      !needle ||
      endpoint.pathTemplate.toLowerCase().includes(needle) ||
      endpoint.name.toLowerCase().includes(needle);
    if (!matches) continue;
    const resource = resourceOf(endpoint.pathTemplate);
    groups.set(resource, [...(groups.get(resource) ?? []), endpoint]);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        title={t("console.pickEndpoint")}
        className="flex h-full shrink-0 items-center gap-1.5 border-l border-line px-3 font-sans text-[13px] font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
      >
        {t("console.endpoints")}
        <IconChevronDown className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 flex max-h-[min(28rem,var(--radix-popover-content-available-height))] w-[min(34rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-overlay data-[state=open]:animate-pop-in"
        >
          <div className="relative border-b border-line">
            <IconSearch
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-fg-subtle"
            />
            <input
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- the menu opens to search in it
              autoFocus
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("console.searchEndpoints")}
              aria-label={t("console.searchEndpoints")}
              className="h-11 w-full bg-transparent pr-3 pl-10 text-sm outline-none placeholder:text-fg-subtle"
            />
          </div>
          <div className="overflow-y-auto p-1.5">
            {groups.size === 0 && (
              <p className="px-3 py-3 text-sm text-fg-subtle">{t("console.noEndpoints")}</p>
            )}
            {[...groups].map(([resource, items]) => (
              <section key={resource} className="pb-1">
                <h3 className="px-2.5 pt-2 pb-1 font-mono text-[11px] font-medium text-fg-subtle">
                  {resource}
                </h3>
                <ul>
                  {items.map((endpoint) => (
                    <li key={endpoint.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onPick(endpoint);
                          setOpen(false);
                          setQuery("");
                        }}
                        className="flex h-9 w-full items-center gap-3 rounded-lg px-2.5 text-left transition-colors hover:bg-subtle"
                      >
                        <span
                          className={cn(
                            "w-12 shrink-0 font-mono text-[11px] font-semibold",
                            METHOD_TEXT[endpoint.method],
                          )}
                        >
                          {endpoint.method}
                        </span>
                        <span className="min-w-0 truncate font-mono text-[13px]">
                          <PathTemplate path={endpoint.pathTemplate} />
                        </span>
                        <span className="ml-auto min-w-0 shrink truncate pl-3 text-xs text-fg-subtle">
                          {endpoint.name}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
