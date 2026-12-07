import { memo } from "react";
import { useTranslation } from "react-i18next";

import { HTTP_METHODS, type HttpMethod } from "@/features/endpoints/api";
import { METHOD_SOFT } from "@/features/endpoints/endpoint-styles";
import { cn } from "@/lib/cn";

import type { RequestLogSummary } from "./api";
import { statusColor } from "./inspector-format";

const isMethod = (method: string): method is HttpMethod =>
  HTTP_METHODS.some((known) => known === method);

/** One request as a card; memoized so a new request does not re-render the others. */
const RequestCard = memo(function RequestCard({
  request,
  active,
  onSelect,
}: {
  request: RequestLogSummary;
  active: boolean;
  onSelect: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <button
      type="button"
      onClick={() => onSelect(request.id)}
      aria-current={active ? "true" : undefined}
      aria-label={`${request.method} ${request.path} ${request.status}`}
      className={cn(
        "flex w-full items-center gap-4 rounded-xl border bg-surface px-4 py-3 text-left shadow-card transition-colors",
        active ? "border-brand" : "border-line hover:border-line-strong",
      )}
    >
      <span
        className={cn(
          "w-16 shrink-0 rounded-md py-0.5 text-center font-mono text-[11px] font-semibold",
          isMethod(request.method) ? METHOD_SOFT[request.method] : "bg-subtle",
        )}
      >
        {request.method}
      </span>
      <span className="min-w-0 flex-1 truncate font-mono text-sm">
        {request.path}
        {request.query && <span className="text-fg-subtle">?{request.query}</span>}
      </span>
      <span className="hidden max-w-[16rem] min-w-0 shrink truncate text-sm text-fg-muted md:block">
        {request.endpointName ?? (
          <span className="text-fg-subtle">{t("inspector.noEndpoint")}</span>
        )}
        {request.responseName && (
          <span className="text-fg-subtle"> {`«${request.responseName}»`}</span>
        )}
      </span>
      <span className="hidden w-20 shrink-0 text-right text-xs text-fg-subtle tabular-nums sm:block">
        {new Date(request.handledAt).toLocaleTimeString(i18n.language, {
          hour12: false,
        })}
      </span>
      <span className="w-16 shrink-0 text-right text-xs text-fg-subtle tabular-nums">
        {request.durationMs} ms
      </span>
      <span
        className={cn(
          "inline-flex w-14 shrink-0 items-center justify-end gap-1.5 font-mono text-sm font-semibold tabular-nums",
          statusColor(request.status),
        )}
      >
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {request.status}
      </span>
    </button>
  );
});

/** The requests, newest first, as cards; the selected one is marked and new ones slide in. */
export function RequestList({
  requests,
  selected,
  onSelect,
  fresh,
}: {
  requests: RequestLogSummary[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** Requests that just arrived, to animate. */
  fresh: ReadonlySet<string>;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {requests.map((request) => (
        <li key={request.id} className={fresh.has(request.id) ? "animate-pop-in" : undefined}>
          <RequestCard request={request} active={request.id === selected} onSelect={onSelect} />
        </li>
      ))}
    </ul>
  );
}
