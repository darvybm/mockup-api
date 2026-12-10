import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useParams } from "react-router";

import {
  FeatureAuth,
  IconCode,
  IconCopy,
  IconFilter,
  IconPlay,
  TabBody,
  TabHeaders,
} from "@/components/icons";
import { Select } from "@/components/ui/Select";
import { toast } from "@/components/ui/toast";
import { HTTP_METHODS, useEndpoints, type EndpointSummary } from "@/features/endpoints/api";
import { CodeEditor, CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { reasonOf } from "@/features/endpoints/editor/constants";
import { METHOD_SOFT } from "@/features/endpoints/endpoint-styles";
import { buildParts } from "@/features/endpoints/request-snippet";
import { useProject, type Project } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { AuthTab } from "./AuthTab";
import { CODE_FORMATS, toCode, type CodeFormat } from "./console-code";
import {
  defaultHeaders,
  EMPTY_REQUEST,
  fromUrlText,
  isConsoleRequest,
  methodHasBody,
  NO_AUTH,
  outgoing,
  row,
  urlText,
  useConsoleHistory,
  type ConsoleAuth,
  type ConsoleRequest,
  type ConsoleResponse,
} from "./console-request";
import { ConsoleHistory } from "./ConsoleHistory";
import { EndpointPicker } from "./EndpointPicker";
import { ResponsePanel } from "./ResponsePanel";
import { RowsEditor } from "./RowsEditor";

type RequestTab = "params" | "headers" | "body" | "auth" | "code";
const REQUEST_TABS: readonly RequestTab[] = ["params", "headers", "body", "auth", "code"];
const TAB_ICON = {
  params: IconFilter,
  headers: TabHeaders,
  body: TabBody,
  auth: FeatureAuth,
  code: IconCode,
} satisfies Record<RequestTab, unknown>;

function TabIcon({ tab }: { tab: RequestTab }) {
  const Icon = TAB_ICON[tab];
  return <Icon className="size-4" aria-hidden />;
}

/** The auth tab set to the project's scheme, with the credentials still to fill in. */
function projectAuth(project: Project | undefined): ConsoleAuth {
  const auth = project?.auth;
  if (!auth || auth.type === "NONE") return NO_AUTH;
  return { ...NO_AUTH, type: auth.type, apiKeyHeader: auth.apiKeyHeader ?? NO_AUTH.apiKeyHeader };
}

/** A request to an endpoint: sample path parameters, query and body, as the copied ones. */
function requestFor(endpoint: EndpointSummary, auth: ConsoleAuth): ConsoleRequest {
  const parts = buildParts({ method: endpoint.method, pathTemplate: endpoint.pathTemplate });
  const path = endpoint.pathTemplate.replace(/\{([^}]+)\}/g, (_match, name: string) =>
    encodeURIComponent(parts.params[name] ?? "1"),
  );
  return {
    method: endpoint.method,
    path,
    query: parts.query.map(([name, value]) => row(name, value)),
    headers: defaultHeaders(endpoint.method),
    body: parts.body === undefined ? "" : JSON.stringify(parts.body, null, 2),
    auth,
  };
}

/**
 * Sends real requests to the project's mock API: the request with its params, headers, body,
 * auth and code on top, the response below, and the history on the side. In mock mode the mock
 * API is answered in the browser.
 */
export function ConsolePage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const location = useLocation();
  const project = useProject(projectId);
  const endpoints = useEndpoints(projectId);
  const history = useConsoleHistory(projectId);
  // The test drawer can open the console with its request.
  const [request, setRequest] = useState<ConsoleRequest>(() => {
    const state: unknown = location.state;
    const incoming =
      typeof state === "object" && state !== null && "request" in state ? state.request : null;
    return isConsoleRequest(incoming) ? incoming : EMPTY_REQUEST;
  });
  const [tab, setTab] = useState<RequestTab>("params");
  const [format, setFormat] = useState<CodeFormat>("curl");
  const [response, setResponse] = useState<ConsoleResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const publicId = project.data?.publicId;
  const hasBody = methodHasBody(request.method);
  const projectType = project.data?.auth.type ?? "NONE";

  const edit = (next: ConsoleRequest) => {
    setRequest(next);
    setCurrent(null);
  };

  const load = (next: ConsoleRequest, historyId: string | null = null) => {
    setRequest(next);
    setCurrent(historyId);
    setResponse(null);
    setError(null);
  };

  const send = async () => {
    if (!publicId || sending) return;
    setSending(true);
    setError(null);
    const out = outgoing(publicId, request);
    const started = performance.now();
    try {
      const headers = new Headers();
      for (const [name, value] of out.headers) headers.append(name, value);
      const result = await fetch(out.url, {
        method: out.method,
        headers,
        body: out.body,
        credentials: "omit",
      });
      const body = await result.text();
      const durationMs = Math.round(performance.now() - started);
      setResponse({
        status: result.status,
        statusText: result.statusText || reasonOf(result.status),
        durationMs,
        headers: [...result.headers.entries()],
        body,
        sizeBytes: new TextEncoder().encode(body).length,
      });
      setCurrent(history.add({ request, status: result.status, durationMs }));
    } catch (caught) {
      setResponse(null);
      setError(caught instanceof Error ? caught.message : String(caught));
      setCurrent(history.add({ request, status: null, durationMs: null }));
    } finally {
      setSending(false);
    }
  };

  const code = publicId ? toCode(format, outgoing(publicId, request), window.location.origin) : "";
  const counts: Partial<Record<RequestTab, number>> = {
    params: request.query.filter((item) => item.enabled).length,
    headers: request.headers.filter((item) => item.enabled).length,
  };

  return (
    <div
      role="presentation"
      className="flex flex-col gap-6"
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
          event.preventDefault();
          void send();
        }
      }}
    >
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <h1 className="relative text-[32px] leading-tight font-bold tracking-[-0.03em]">
          {t("nav.console")}
        </h1>
      </div>

      {/* The request and, below it, the response filling the screen; the history on its own beside. */}
      <div className="grid gap-6 xl:h-[calc(100dvh-12.5rem)] xl:min-h-[36rem] xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-h-0 min-w-0 flex-col gap-4">
          {/* The request. */}
          <section className="flex shrink-0 flex-col gap-3 rounded-2xl bg-surface p-4 pb-3 shadow-card xl:max-h-[55%] xl:overflow-y-auto">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select
                value={request.method}
                onValueChange={(method) =>
                  edit({
                    ...request,
                    method,
                    headers: methodHasBody(method)
                      ? request.headers.some((item) => item.name.toLowerCase() === "content-type")
                        ? request.headers
                        : [...request.headers, row("Content-Type", "application/json")]
                      : request.headers,
                  })
                }
                options={HTTP_METHODS.map((method) => ({ value: method, label: method }))}
                aria-label={t("console.method")}
                size="lg"
                className={cn(
                  "border-transparent font-mono font-semibold sm:w-32",
                  METHOD_SOFT[request.method],
                )}
              />
              <div className="flex h-11 min-w-0 flex-1 items-center overflow-hidden rounded-xl border border-line bg-surface font-mono text-[15px] transition-colors focus-within:border-brand">
                <span className="shrink-0 pl-4 text-fg-subtle">/m/{publicId ?? "…"}</span>
                <input
                  value={urlText(request)}
                  onChange={(event) => edit(fromUrlText(event.target.value, request))}
                  aria-label={t("console.path")}
                  spellCheck={false}
                  className="h-full min-w-0 flex-1 bg-transparent pr-3 outline-none"
                />
                <EndpointPicker
                  endpoints={endpoints.data?.content ?? []}
                  onPick={(endpoint) => load(requestFor(endpoint, projectAuth(project.data)))}
                />
              </div>
              <button
                type="button"
                onClick={() => void send()}
                disabled={!publicId || sending}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 self-center rounded-xl bg-brand px-4 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                <IconPlay className="size-4" aria-hidden />
                {sending ? t("console.sending") : t("editor.test.send")}
              </button>
            </div>

            <div
              role="tablist"
              className="scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
            >
              {REQUEST_TABS.map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={tab === option}
                  onClick={() => setTab(option)}
                  className={cn(
                    "relative flex h-9 shrink-0 items-center gap-1.5 px-2.5 text-sm transition-colors",
                    tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
                  )}
                >
                  <TabIcon tab={option} />
                  {t(`console.tabs.${option}`)}
                  {counts[option] ? (
                    <span className="text-xs text-fg-subtle tabular-nums">{counts[option]}</span>
                  ) : null}
                  {option === "auth" && request.auth.type !== "NONE" && (
                    <span aria-hidden className="size-1.5 rounded-full bg-brand" />
                  )}
                  {tab === option && (
                    <span className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-brand" />
                  )}
                </button>
              ))}
            </div>

            <div>
              {tab === "params" && (
                <RowsEditor
                  rows={request.query}
                  onChange={(query) => edit({ ...request, query })}
                  namePlaceholder={t("editor.test.queryName")}
                  addLabel={t("editor.test.addQuery")}
                />
              )}
              {tab === "headers" && (
                <RowsEditor
                  rows={request.headers}
                  onChange={(headers) => edit({ ...request, headers })}
                  namePlaceholder={t("editor.test.headerName")}
                  addLabel={t("editor.test.addHeader")}
                />
              )}
              {tab === "body" &&
                (hasBody ? (
                  <div className="flex overflow-hidden rounded-xl border border-line">
                    <CodeEditor
                      value={request.body}
                      onChange={(body) => edit({ ...request, body })}
                      language="json"
                      errorMessage={t("editor.errors.json")}
                      variables={[]}
                      label={t("console.tabs.body")}
                    />
                  </div>
                ) : (
                  <p className="py-6 text-center text-sm text-fg-subtle">
                    {t("console.noBody", { method: request.method })}
                  </p>
                ))}
              {tab === "auth" && (
                <AuthTab
                  auth={request.auth}
                  onChange={(auth) => edit({ ...request, auth })}
                  projectType={projectType}
                />
              )}
              {tab === "code" && (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <div role="tablist" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
                      {CODE_FORMATS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          role="tab"
                          aria-selected={format === option}
                          onClick={() => setFormat(option)}
                          className={cn(
                            "h-7 rounded-md px-3 text-xs font-medium transition-colors",
                            format === option
                              ? "bg-surface text-fg shadow-sm"
                              : "text-fg-muted hover:text-fg",
                          )}
                        >
                          {t(`console.formats.${option}`)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(code)
                          .then(() => toast.success(t("console.copied")))
                      }
                      className="inline-flex h-8 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium transition-colors hover:bg-subtle"
                    >
                      <IconCopy className="size-4" aria-hidden />
                      {t("console.copyCode")}
                    </button>
                  </div>
                  <CodeViewer
                    value={code}
                    language="text"
                    label={t("console.tabs.code")}
                    maxHeight="20rem"
                  />
                </div>
              )}
            </div>
          </section>

          <ResponsePanel response={response} error={error} sending={sending} />
        </div>

        <ConsoleHistory
          entries={history.entries}
          current={current}
          onPick={(entry) => load(entry.request, entry.id)}
          onClear={history.clear}
        />
      </div>
    </div>
  );
}
