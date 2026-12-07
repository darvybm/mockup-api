import { Dialog as DialogPrimitive } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconCheck, IconClose, IconPlay, IconPlus, NavConsole } from "@/components/icons";
import { Kbd } from "@/components/ui/Kbd";
import { Select } from "@/components/ui/Select";
import { InDevelopment } from "@/features/landing/InDevelopment";
import { cn } from "@/lib/cn";

import { METHOD_SOFT } from "../endpoint-styles";
import { PathTemplate } from "../PathTemplate";
import { buildParts } from "../request-snippet";
import { reasonOf, statusTone } from "./constants";
import { pathParams, type EndpointFormValues } from "./endpoint-form";
import type { TestRequest } from "./evaluate";
import { ruleSentence } from "./rule-summary";
import { simulate, type Outcome, type ProjectRuntime } from "./simulate";

type RequestTab = "query" | "headers" | "body";

/** The request to start from: a plain one, or one that meets a response's rules. */
function presetRequest(
  values: EndpointFormValues,
  runtime: ProjectRuntime,
  preset: string,
): TestRequest {
  const response = preset === "basic" ? undefined : values.responses[Number(preset)];
  const parts = buildParts({
    method: values.method,
    pathTemplate: values.pathTemplate,
    auth: values.authMode === "NONE" ? undefined : runtime.auth,
    rules: response?.rules,
    matchMode: response?.matchMode,
  });
  return {
    params: parts.params,
    query: parts.query,
    headers:
      parts.body === undefined
        ? parts.headers
        : [["Content-Type", "application/json"], ...parts.headers],
    body: parts.body === undefined ? "" : JSON.stringify(parts.body, null, 2),
  };
}

const prettyBody = (body: string) => {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
};

/** Editable name and value pairs, for the query and the headers of the request. */
function PairsEditor({
  pairs,
  onChange,
  namePlaceholder,
  addLabel,
  removeLabel,
}: {
  pairs: [string, string][];
  onChange: (pairs: [string, string][]) => void;
  namePlaceholder: string;
  addLabel: string;
  removeLabel: string;
}) {
  const update = (index: number, at: 0 | 1, value: string) =>
    onChange(
      pairs.map((pair, current): [string, string] =>
        current === index ? (at === 0 ? [value, pair[1]] : [pair[0], value]) : pair,
      ),
    );
  return (
    <div className="flex flex-col gap-2">
      {pairs.map(([name, value], index) => (
        // oxlint-disable-next-line no-array-index-key -- rows have no identity besides their place
        <div key={index} className="flex items-center gap-2">
          <input
            value={name}
            onChange={(event) => update(index, 0, event.target.value)}
            placeholder={namePlaceholder}
            aria-label={namePlaceholder}
            spellCheck={false}
            className="h-9 w-2/5 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none focus:border-brand"
          />
          <input
            value={value}
            onChange={(event) => update(index, 1, event.target.value)}
            placeholder="valor"
            aria-label={`${name || namePlaceholder}: valor`}
            spellCheck={false}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none focus:border-brand"
          />
          <button
            type="button"
            onClick={() => onChange(pairs.filter((_pair, current) => current !== index))}
            aria-label={removeLabel}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
          >
            <IconClose className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...pairs, ["", ""]])}
        className="inline-flex h-9 w-fit items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg"
      >
        <IconPlus className="size-4" aria-hidden />
        {addLabel}
      </button>
    </div>
  );
}

/** The result of a test: what answered, why, and the response itself. */
function OutcomeView({
  outcome,
  values,
  onShowResponse,
  onEnable,
}: {
  outcome: Outcome;
  values: EndpointFormValues;
  onShowResponse: (index: number) => void;
  /** Turns the endpoint on (unsaved) and tests again. */
  onEnable: () => void;
}) {
  const { t } = useTranslation();
  const chosen =
    outcome.responseIndex === undefined ? undefined : values.responses[outcome.responseIndex];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "rounded-lg px-2.5 py-1 font-mono text-lg font-semibold",
            statusTone(outcome.status),
          )}
        >
          {outcome.status}
        </span>
        <span className="text-sm font-medium">{reasonOf(outcome.status)}</span>
        <span className="ml-auto rounded-full border border-line px-2.5 py-0.5 text-xs text-fg-muted tabular-nums">
          {t("editor.test.latency", { ms: outcome.delayMs })}
        </span>
      </div>

      {/* What answered. */}
      <div className="flex flex-col gap-2 rounded-xl border border-line p-3.5 text-sm">
        {outcome.kind === "response" || outcome.kind === "failure" ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-fg-muted">{t("editor.test.answeredBy")}</span>
            <button
              type="button"
              onClick={() =>
                outcome.responseIndex !== undefined && onShowResponse(outcome.responseIndex)
              }
              className="inline-flex items-center gap-2 rounded-lg px-1.5 py-0.5 font-medium transition-colors hover:bg-subtle"
            >
              {chosen?.name || t("editor.untitled")}
              <span className="font-mono text-xs text-fg-subtle">
                {chosen?.defaultResponse ? t("editor.default") : `#${outcome.responseIndex}`}
              </span>
            </button>
            {outcome.kind === "failure" && (
              <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger">
                {t("editor.test.failed", { rate: chosen?.failureRate ?? 0 })}
              </span>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium text-warning">{t(`editor.test.rejected.${outcome.kind}`)}</p>
            {outcome.kind === "disabled" && (
              <button
                type="button"
                onClick={onEnable}
                className="inline-flex h-8 items-center rounded-lg border border-line px-3 text-xs font-medium text-fg transition-colors hover:bg-subtle"
              >
                {t("editor.test.enableAndRetry")}
              </button>
            )}
          </div>
        )}

        {/* How it was chosen: each conditional response checked, in order. */}
        {outcome.evaluation && outcome.evaluation.checked.length > 0 && (
          <ol className="mt-1 flex flex-col gap-2 border-t border-line pt-3">
            {outcome.evaluation.checked.map((check) => {
              const response = values.responses[check.index];
              return (
                <li key={check.index} className="flex flex-col gap-1">
                  <span className="flex items-center gap-2">
                    {check.matched ? (
                      <IconCheck
                        className="size-4 shrink-0 text-success"
                        aria-label={t("editor.test.matched")}
                      />
                    ) : (
                      <IconClose
                        className="size-4 shrink-0 text-fg-subtle"
                        aria-label={t("editor.test.notMatched")}
                      />
                    )}
                    <span className={check.matched ? "font-medium" : "text-fg-muted"}>
                      {response?.name || t("editor.untitled")}
                    </span>
                    <span className="font-mono text-xs text-fg-subtle">#{check.index}</span>
                  </span>
                  <ul className="flex flex-col gap-0.5 pl-6 text-xs">
                    {check.rules.map((rule, index) => (
                      // oxlint-disable-next-line no-array-index-key -- rules keep their order here
                      <li key={index} className={rule.matched ? "text-fg-muted" : "text-fg-subtle"}>
                        {rule.matched ? (
                          <IconCheck
                            className="mr-1.5 inline size-3.5 align-[-2px] text-success"
                            aria-hidden
                          />
                        ) : (
                          <IconClose
                            className="mr-1.5 inline size-3.5 align-[-2px] text-danger"
                            aria-hidden
                          />
                        )}
                        {ruleSentence(rule.rule, t)}
                        <span className="ml-1.5 font-mono text-fg-subtle">
                          {rule.actual === null
                            ? t("editor.test.missing")
                            : t("editor.test.received", { value: rule.actual })}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold text-fg-muted">{t("editor.test.responseHeaders")}</h4>
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1 font-mono text-xs">
          {outcome.headers.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="truncate text-fg-muted">{name}</dt>
              <dd className="truncate text-fg">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-2">
        <h4 className="text-xs font-semibold text-fg-muted">{t("editor.test.responseBody")}</h4>
        <pre className="max-h-96 overflow-auto rounded-xl border border-line bg-canvas p-3.5 font-mono text-xs leading-5 text-fg">
          {outcome.body ? prettyBody(outcome.body) : t("editor.test.emptyBody")}
        </pre>
      </div>
    </div>
  );
}

/**
 * Live test, in a drawer next to the editor: a request (prefilled, editable) and what the
 * engine would answer with the endpoint as it is on screen, saved or not.
 */
export function TestDrawer({
  open,
  onOpenChange,
  runtime,
  basePath,
  onShowResponse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  runtime: ProjectRuntime;
  /** Base path of the project's mocks, such as /m/k3x9q2, for the instance of error bodies. */
  basePath: string;
  onShowResponse: (index: number) => void;
}) {
  const { t } = useTranslation();
  const { getValues, setValue } = useFormContext<EndpointFormValues>();
  const [preset, setPreset] = useState("basic");
  const [request, setRequest] = useState<TestRequest>(() =>
    presetRequest(getValues(), runtime, "basic"),
  );
  const [tab, setTab] = useState<RequestTab>("query");
  const [outcome, setOutcome] = useState<{ result: Outcome; values: EndpointFormValues }>();
  const [waiting, setWaiting] = useState<number>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const values = getValues();
  const params = pathParams(values.pathTemplate);

  useEffect(() => () => clearTimeout(timer.current), []);

  const applyPreset = (next: string) => {
    setPreset(next);
    setRequest(presetRequest(getValues(), runtime, next));
  };

  const send = () => {
    const snapshot = structuredClone(getValues());
    const path = snapshot.pathTemplate.replace(
      /\{([^}]+)\}/g,
      (_match, name: string) => request.params[name] ?? "",
    );
    const result = simulate(snapshot, request, runtime, `${basePath}${path}`, Date.now());
    clearTimeout(timer.current);
    setOutcome(undefined);
    setWaiting(result.delayMs);
    timer.current = setTimeout(() => {
      setWaiting(undefined);
      setOutcome({ result, values: snapshot });
    }, result.delayMs);
  };

  const presets = [
    { value: "basic", label: t("endpoints.snippet.basic") },
    ...values.responses.flatMap((response, index) =>
      response.defaultResponse || response.rules.length === 0
        ? []
        : [
            {
              value: String(index),
              label: t("endpoints.snippet.triggers", {
                name: response.name || t("editor.untitled"),
              }),
            },
          ],
    ),
  ];
  const counts: Record<RequestTab, number | undefined> = {
    query: request.query.length,
    headers: request.headers.length,
    body: undefined,
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/60 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          onKeyDown={(event) => {
            if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
              event.preventDefault();
              send();
            }
          }}
          className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[560px] flex-col border-l border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-slide-in-right"
        >
          <div className="flex flex-col gap-3 border-b border-line px-5 py-4">
            <div className="flex items-center gap-3">
              <DialogPrimitive.Title className="text-base font-semibold">
                {t("editor.test.title")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {t("editor.test.description")}
              </DialogPrimitive.Description>
              <span
                className={cn(
                  "rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold",
                  METHOD_SOFT[values.method],
                )}
              >
                {values.method}
              </span>
              <PathTemplate
                path={values.pathTemplate}
                className="min-w-0 truncate font-mono text-sm"
              />
              <DialogPrimitive.Close
                aria-label={t("common.close")}
                className="ml-auto grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              >
                <IconClose className="size-4" aria-hidden />
              </DialogPrimitive.Close>
            </div>
            <button
              type="button"
              disabled
              className="inline-flex w-fit items-center gap-2 text-xs text-fg-subtle disabled:cursor-not-allowed"
            >
              <NavConsole className="size-4" aria-hidden />
              {t("editor.test.openInConsole")}
              <InDevelopment />
            </button>
          </div>

          <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-5 py-5">
            {/* The request. */}
            <section className="flex flex-col gap-4" aria-label={t("editor.test.request")}>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-fg-muted">{t("editor.test.preset")}</span>
                <Select
                  aria-label={t("editor.test.preset")}
                  value={preset}
                  onValueChange={applyPreset}
                  options={presets}
                  className="rounded-xl"
                />
              </label>

              {params.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-fg-muted">
                    {t("editor.test.params")}
                  </span>
                  {params.map((param) => (
                    <label key={param} className="flex items-center gap-2">
                      <span className="w-28 shrink-0 truncate rounded-lg bg-brand-soft/60 px-2 py-1 font-mono text-xs text-brand-soft-fg">
                        {`{${param}}`}
                      </span>
                      <input
                        value={request.params[param] ?? ""}
                        onChange={(event) =>
                          setRequest({
                            ...request,
                            params: { ...request.params, [param]: event.target.value },
                          })
                        }
                        aria-label={param}
                        spellCheck={false}
                        className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none focus:border-brand"
                      />
                    </label>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-3">
                <div role="tablist" className="flex gap-1 border-b border-line">
                  {(["query", "headers", "body"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      role="tab"
                      aria-selected={tab === option}
                      onClick={() => setTab(option)}
                      className={cn(
                        "relative flex h-9 items-center gap-2 px-2.5 text-sm transition-colors",
                        tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
                      )}
                    >
                      {t(`editor.test.tabs.${option}`)}
                      {counts[option] !== undefined && (
                        <span className="rounded-md bg-subtle px-1.5 text-xs text-fg-muted tabular-nums">
                          {counts[option]}
                        </span>
                      )}
                      {tab === option && (
                        <span className="absolute inset-x-1.5 -bottom-px h-0.5 rounded-full bg-brand" />
                      )}
                    </button>
                  ))}
                </div>
                {tab === "query" && (
                  <PairsEditor
                    pairs={request.query}
                    onChange={(query) => setRequest({ ...request, query })}
                    namePlaceholder={t("editor.test.queryName")}
                    addLabel={t("editor.test.addQuery")}
                    removeLabel={t("editor.test.remove")}
                  />
                )}
                {tab === "headers" && (
                  <PairsEditor
                    pairs={request.headers}
                    onChange={(headers) => setRequest({ ...request, headers })}
                    namePlaceholder={t("editor.test.headerName")}
                    addLabel={t("editor.test.addHeader")}
                    removeLabel={t("editor.test.remove")}
                  />
                )}
                {tab === "body" && (
                  <textarea
                    value={request.body}
                    onChange={(event) => setRequest({ ...request, body: event.target.value })}
                    aria-label={t("editor.test.tabs.body")}
                    spellCheck={false}
                    rows={8}
                    placeholder='{ "name": "Ash" }'
                    className="resize-y rounded-xl border border-line bg-surface px-3.5 py-3 font-mono text-[13px] leading-6 outline-none focus:border-brand"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={send}
                className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
              >
                <IconPlay className="size-4" aria-hidden />
                {t("editor.test.send")}
                <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl Enter
                </span>
              </button>
            </section>

            {/* The result. */}
            <section
              aria-live="polite"
              aria-label={t("editor.test.result")}
              className="flex flex-col gap-4 border-t border-line pt-5"
            >
              {waiting !== undefined ? (
                <p className="flex items-center gap-2.5 text-sm text-fg-muted">
                  <span className="size-2 animate-blink rounded-full bg-brand" />
                  {t("editor.test.waiting", { ms: waiting })}
                </p>
              ) : outcome ? (
                <OutcomeView
                  outcome={outcome.result}
                  values={outcome.values}
                  onShowResponse={onShowResponse}
                  onEnable={() => {
                    setValue("enabled", true, { shouldDirty: true });
                    send();
                  }}
                />
              ) : (
                <p className="flex items-center gap-2 text-sm text-fg-subtle">
                  {t("editor.test.empty")} <Kbd>Ctrl</Kbd>
                  <Kbd>Enter</Kbd>
                </p>
              )}
            </section>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
