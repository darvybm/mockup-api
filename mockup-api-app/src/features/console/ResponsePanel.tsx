import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCopy, IconDownload, IconWrap } from "@/components/icons";
import { Kbd } from "@/components/ui/Kbd";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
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

const ACTION =
  "grid size-8 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg aria-pressed:bg-subtle aria-pressed:text-fg";

/** Saves a text as a file the browser downloads. */
function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The response, filling the lower part of the workspace: a status bar, then the body as JSON or raw text, or its headers. */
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
  const [wrap, setWrap] = useState(false);
  const json = response ? isJson(response.body) : false;
  const shown: View = view === "json" && !json ? "raw" : view;
  // What the panel shows, as text: what copying and downloading take.
  const text = !response
    ? ""
    : shown === "headers"
      ? response.headers.map(([name, value]) => `${name}: ${value}`).join("\n")
      : shown === "json"
        ? prettyBody(response.body)
        : response.body;

  return (
    <section
      aria-live="polite"
      aria-busy={sending}
      className={cn(
        "flex flex-col overflow-hidden rounded-2xl bg-surface shadow-card",
        // Empty, it stays small; with an answer it takes the rest of the screen.
        response ? "min-h-72 flex-1" : "min-h-44",
      )}
    >
      <div className="flex min-h-12 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2">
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
            <span className="font-medium text-fg-muted">{t("console.response")}</span>
          )}
        </div>
        {response && (
          <div className="flex items-center gap-1">
            <div role="tablist" className="mr-2 flex gap-0.5 rounded-lg bg-subtle p-0.5">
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
                    shown === option
                      ? "bg-surface text-fg shadow-sm"
                      : "text-fg-muted hover:text-fg",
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
            {shown !== "headers" && (
              <Tooltip content={t("console.wrapLines")}>
                <button
                  type="button"
                  aria-label={t("console.wrapLines")}
                  aria-pressed={wrap}
                  onClick={() => setWrap((current) => !current)}
                  className={ACTION}
                >
                  <IconWrap className="size-4" aria-hidden />
                </button>
              </Tooltip>
            )}
            <Tooltip content={t("console.copyResponse")}>
              <button
                type="button"
                aria-label={t("console.copyResponse")}
                disabled={!text}
                onClick={() =>
                  void navigator.clipboard
                    .writeText(text)
                    .then(() => toast.success(t("console.responseCopied")))
                }
                className={cn(ACTION, "disabled:opacity-40")}
              >
                <IconCopy className="size-4" aria-hidden />
              </button>
            </Tooltip>
            <Tooltip content={t("console.downloadResponse")}>
              <button
                type="button"
                aria-label={t("console.downloadResponse")}
                disabled={!text}
                onClick={() =>
                  shown === "json"
                    ? download(text, `response-${response.status}.json`, "application/json")
                    : download(text, `response-${response.status}.txt`, "text/plain")
                }
                className={cn(ACTION, "disabled:opacity-40")}
              >
                <IconDownload className="size-4" aria-hidden />
              </button>
            </Tooltip>
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {error ? (
          <p className="m-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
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
          <dl className="grid grid-cols-[minmax(0,14rem)_minmax(0,1fr)] gap-x-6 gap-y-2 overflow-y-auto p-4 font-mono text-[13px]">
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
            wrap={wrap}
            fill
          />
        ) : (
          <p className="m-auto text-sm text-fg-subtle">{t("editor.test.emptyBody")}</p>
        )}
      </div>
    </section>
  );
}
