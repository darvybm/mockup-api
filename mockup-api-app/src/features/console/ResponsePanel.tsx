import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Kbd } from "@/components/ui/Kbd";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { cn } from "@/lib/cn";
import { prettyBody } from "@/lib/pretty-json";

import type { ConsoleResponse } from "./console-request";

type View = "json" | "raw" | "headers";

const formatSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;

const statusColor = (status: number) =>
  status >= 500 ? "text-danger" : status >= 400 ? "text-warning" : "text-success";

const isJson = (body: string) => {
  try {
    JSON.parse(body);
    return true;
  } catch {
    return false;
  }
};

/** The response: a status bar, then the body as JSON or raw text, or its headers. */
export function ResponsePanel({
  response,
  error,
  sending,
}: {
  response: ConsoleResponse | null;
  error: string | null;
  sending: boolean;
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("json");
  const json = response ? isJson(response.body) : false;
  const shown: View = view === "json" && !json ? "raw" : view;

  return (
    <section
      aria-live="polite"
      aria-busy={sending}
      className="flex min-h-72 flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="flex min-h-8 flex-wrap items-center gap-4 text-sm">
          {response ? (
            <>
              <span
                className={cn(
                  "inline-flex items-center gap-2 font-mono font-semibold",
                  statusColor(response.status),
                )}
              >
                <span aria-hidden className="size-2 rounded-full bg-current" />
                {response.status} {response.statusText}
              </span>
              <span className="text-fg-muted tabular-nums">{response.durationMs} ms</span>
              <span className="text-fg-muted tabular-nums">{formatSize(response.sizeBytes)}</span>
            </>
          ) : (
            <span className="font-medium">{t("console.response")}</span>
          )}
        </div>
        {response && (
          <div role="tablist" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
            {(["json", "raw", "headers"] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={shown === option}
                disabled={option === "json" && !json}
                onClick={() => setView(option)}
                className={cn(
                  "h-7 rounded-md px-3 text-xs font-medium transition-colors disabled:opacity-40",
                  shown === option ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
                )}
              >
                {t(`console.views.${option}`)}
                {option === "headers" && (
                  <span className="ml-1.5 text-fg-subtle tabular-nums">
                    {response.headers.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        {error ? (
          <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {t("console.failed")}: {error}
          </p>
        ) : !response ? (
          <p className="m-auto flex items-center gap-1.5 text-sm text-fg-subtle">
            {sending ? t("console.sending") : t("console.empty")}
            {!sending && (
              <>
                <Kbd>Ctrl</Kbd>
                <Kbd>Enter</Kbd>
              </>
            )}
          </p>
        ) : shown === "headers" ? (
          <dl className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)] gap-x-6 gap-y-2 font-mono text-[13px]">
            {response.headers.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="truncate text-fg-muted">{name}</dt>
                <dd className="break-all">{value}</dd>
              </div>
            ))}
          </dl>
        ) : response.body ? (
          <CodeViewer
            value={shown === "json" ? prettyBody(response.body) : response.body}
            language={shown === "json" ? "json" : "text"}
            label={t("console.responseBody")}
          />
        ) : (
          <p className="m-auto text-sm text-fg-subtle">{t("editor.test.emptyBody")}</p>
        )}
      </div>
    </section>
  );
}
