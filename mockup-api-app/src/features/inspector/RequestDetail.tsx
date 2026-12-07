import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import { NavConsole } from "@/components/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { NO_AUTH, row, type ConsoleRequest } from "@/features/console/console-request";
import { HTTP_METHODS } from "@/features/endpoints/api";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { reasonOf } from "@/features/endpoints/editor/constants";
import { METHOD_TEXT } from "@/features/endpoints/endpoint-styles";
import { cn } from "@/lib/cn";
import { prettyBody } from "@/lib/pretty-json";

import { useRequestLog, type RequestLog } from "./api";
import { isMasked, statusColor } from "./inspector-format";

type Side = "request" | "response";

const isJson = (body: string) => {
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
};

/** The request again in the console; masked credentials are left out. */
function consoleRequest(log: RequestLog): ConsoleRequest | null {
  const method = HTTP_METHODS.find((known) => known === log.method);
  if (!method) return null;
  return {
    method,
    path: log.path,
    query: log.queryParams.map(({ name, value }) => row(name, value)),
    headers: log.requestHeaders
      .filter(({ name, value }) => !isMasked(value) && !/^(host|content-length)$/i.test(name))
      .map(({ name, value }) => row(name, value)),
    body: log.requestBody ?? "",
    auth: NO_AUTH,
  };
}

function Pairs({ title, pairs }: { title: string; pairs: { name: string; value: string }[] }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">
        {title} <span className="tabular-nums">{pairs.length}</span>
      </h3>
      {pairs.length > 0 && (
        <dl className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-x-6 gap-y-1.5 font-mono text-[13px]">
          {pairs.map(({ name, value }) => (
            <div key={`${name}=${value}`} className="contents">
              <dt className="truncate text-fg-muted">{name}</dt>
              <dd className={cn("break-all", isMasked(value) && "text-fg-subtle")}>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Body({ body, truncated }: { body: string | null; truncated: boolean }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-xs font-medium tracking-wide text-fg-subtle uppercase">
        {t("inspector.body")}
        {truncated && (
          <span className="rounded-md bg-warning/10 px-1.5 py-0.5 text-[10px] text-warning normal-case">
            {t("inspector.truncated")}
          </span>
        )}
      </h3>
      {body ? (
        <CodeViewer
          value={isJson(body) ? prettyBody(body) : body}
          language={isJson(body) ? "json" : "text"}
          label={t("inspector.body")}
          maxHeight="24rem"
        />
      ) : (
        <p className="text-sm text-fg-subtle">{t("inspector.noBody")}</p>
      )}
    </section>
  );
}

/** Everything about one request: what answered it, and what was sent and received. */
export function RequestDetail({ projectId, logId }: { projectId: string; logId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [side, setSide] = useState<Side>("response");
  const detail = useRequestLog(projectId, logId);
  const log = detail.data;

  if (!log) {
    return (
      <div className="flex flex-col gap-3 p-5">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-4 h-40 w-full" />
      </div>
    );
  }

  const replay = consoleRequest(log);
  const method = HTTP_METHODS.find((known) => known === log.method);

  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <p className="min-w-0 font-mono text-[15px] break-all">
            <span
              className={cn("mr-2 font-semibold", method ? METHOD_TEXT[method] : "text-fg-muted")}
            >
              {log.method}
            </span>
            {log.path}
            {log.query && <span className="text-fg-subtle">?{log.query}</span>}
          </p>
          {replay && (
            <button
              type="button"
              onClick={() =>
                void navigate(`/app/projects/${projectId}/console`, {
                  state: { request: replay },
                })
              }
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium transition-colors hover:bg-subtle"
            >
              <NavConsole className="size-4" aria-hidden />
              {t("inspector.openInConsole")}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 font-mono font-semibold",
              statusColor(log.status),
            )}
          >
            <span aria-hidden className="size-2 rounded-full bg-current" />
            {log.status} {reasonOf(log.status)}
          </span>
          <span className="text-fg-muted tabular-nums">{log.durationMs} ms</span>
          <span className="text-fg-muted">
            {new Date(log.handledAt).toLocaleString(i18n.language, {
              dateStyle: "medium",
              timeStyle: "medium",
            })}
          </span>
        </div>

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-xl bg-subtle/60 px-4 py-3 text-sm">
          <dt className="text-fg-muted">{t("inspector.endpoint")}</dt>
          <dd className="truncate font-medium">
            {log.endpointId && log.endpointName ? (
              <Link
                to={`/app/projects/${projectId}/endpoints/${log.endpointId}`}
                className="hover:text-brand-text hover:underline"
              >
                {log.endpointName}
              </Link>
            ) : (
              <span className="font-normal text-fg-subtle">{t("inspector.noEndpoint")}</span>
            )}
          </dd>
          <dt className="text-fg-muted">{t("inspector.answeredWith")}</dt>
          <dd className="truncate font-medium">
            {log.responseName ?? (
              <span className="font-normal text-fg-subtle">{t("inspector.engineAnswer")}</span>
            )}
          </dd>
        </dl>
      </div>

      <div role="tablist" className="flex w-fit gap-0.5 rounded-lg bg-subtle p-0.5">
        {(["request", "response"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="tab"
            aria-selected={side === option}
            onClick={() => setSide(option)}
            className={cn(
              "h-8 rounded-md px-4 text-sm font-medium transition-colors",
              side === option ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
            )}
          >
            {t(`inspector.sides.${option}`)}
          </button>
        ))}
      </div>

      {side === "request" ? (
        <div className="flex flex-col gap-5">
          {log.queryParams.length > 0 && (
            <Pairs title={t("inspector.query")} pairs={log.queryParams} />
          )}
          <Pairs title={t("inspector.headers")} pairs={log.requestHeaders} />
          <Body body={log.requestBody} truncated={log.requestBodyTruncated} />
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Pairs title={t("inspector.headers")} pairs={log.responseHeaders} />
          <Body body={log.responseBody} truncated={log.responseBodyTruncated} />
        </div>
      )}
    </div>
  );
}
