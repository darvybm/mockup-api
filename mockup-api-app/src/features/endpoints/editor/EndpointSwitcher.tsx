import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { IconChevronDown, IconChevronLeft, IconChevronRight } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { METHOD_TEXT } from "@/features/projects/project-visuals";
import { cn } from "@/lib/cn";

import { useEndpoints } from "../api";
import { PathTemplate } from "../PathTemplate";

/**
 * Jumps between the project's endpoints without going back to the list: a menu with all of
 * them, and arrows to the previous and next one (in path order).
 */
export function EndpointSwitcher({
  projectId,
  endpointId,
}: {
  projectId: string;
  endpointId: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const endpoints = useEndpoints(projectId);
  const all = endpoints.data?.content ?? [];
  const index = all.findIndex((endpoint) => endpoint.id === endpointId);
  const current = all[index];
  const previous = index > 0 ? all[index - 1] : undefined;
  const next = index >= 0 && index < all.length - 1 ? all[index + 1] : undefined;
  const base = `/app/projects/${projectId}/endpoints`;
  const arrow =
    "grid size-9 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:bg-subtle hover:text-fg aria-disabled:pointer-events-none aria-disabled:opacity-40";

  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger className="inline-flex h-9 max-w-80 items-center gap-2 rounded-xl border border-line px-3 font-mono text-xs transition-colors hover:bg-subtle data-[state=open]:bg-subtle">
          {current ? (
            <>
              <span className={cn("font-semibold", METHOD_TEXT[current.method])}>
                {current.method}
              </span>
              <PathTemplate path={current.pathTemplate} className="truncate text-fg" />
            </>
          ) : (
            <span className="text-fg-subtle">…</span>
          )}
          <IconChevronDown className="size-4 shrink-0 text-fg-subtle" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-96 w-80 overflow-y-auto">
          <DropdownMenuLabel>{t("editor.switchEndpoint")}</DropdownMenuLabel>
          {all.map((endpoint) => (
            <DropdownMenuItem
              key={endpoint.id}
              onSelect={() => void navigate(`${base}/${endpoint.id}`)}
              className={cn("font-mono text-xs", endpoint.id === endpointId && "bg-brand-soft/60")}
            >
              <span className={cn("w-14 shrink-0 font-semibold", METHOD_TEXT[endpoint.method])}>
                {endpoint.method}
              </span>
              <PathTemplate path={endpoint.pathTemplate} className="truncate" />
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Link
        to={previous ? `${base}/${previous.id}` : "#"}
        aria-disabled={!previous}
        aria-label={t("editor.previous")}
        className={arrow}
      >
        <IconChevronLeft className="size-4" aria-hidden />
      </Link>
      <Link
        to={next ? `${base}/${next.id}` : "#"}
        aria-disabled={!next}
        aria-label={t("editor.next")}
        className={arrow}
      >
        <IconChevronRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}
