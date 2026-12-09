import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCopy, IconEye, IconEyeClosed, IconRefresh } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { HelpHint } from "@/components/ui/HelpHint";
import { toast } from "@/components/ui/toast";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { mockBaseUrl, useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { useStreamAction, type StreamDetail } from "./api";
import { sourceId } from "./stream-emitter";

const FORMATS = ["curl", "javascript", "python"] as const;
type Format = (typeof FORMATS)[number];
const HEADER = "X-Control-Key";

/** What a test sends to the control endpoints, and the code to send an event in each format. */
function snippetOf(format: Format, url: string, key: string, event: Record<string, unknown>) {
  const body = JSON.stringify(event);
  if (format === "curl") {
    return `curl -X POST ${url}/events \\\n  -H "${HEADER}: ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '${body}'`;
  }
  if (format === "javascript") {
    return `await fetch("${url}/events", {\n  method: "POST",\n  headers: { "${HEADER}": "${key}", "Content-Type": "application/json" },\n  body: JSON.stringify(${JSON.stringify(event, null, 2).replaceAll("\n", "\n  ")}),\n});`;
  }
  return `import requests\n\nrequests.post(\n    "${url}/events",\n    headers={"${HEADER}": "${key}"},\n    json=${JSON.stringify(event, null, 4).replaceAll("\n", "\n    ").replaceAll("true", "True").replaceAll("false", "False").replaceAll("null", "None")},\n)`;
}

/**
 * The stream's control endpoints for tests: its key, what each endpoint does, and code to send
 * an event, so a test can make the stream do something at the moment it needs.
 */
export function ControlApi({ projectId, stream }: { projectId: string; stream: StreamDetail }) {
  const { t } = useTranslation();
  const project = useProject(projectId).data;
  const rotate = useStreamAction(projectId, stream.id, "control-key");
  const [shown, setShown] = useState(false);
  const [format, setFormat] = useState<Format>("curl");
  const url = project ? `${mockBaseUrl(project.publicId)}${stream.path}/_control` : "";
  const key = stream.controlKey;
  const states = stream.source === "FIELDS" && stream.emitter.enabled ? stream.emitter.states : [];
  const exampleSource = sourceId(stream.emitter, 0);
  const endpoints: Array<{
    path: string;
    body: string | null;
    key: "events" | "state" | "pause" | "resume" | "restart";
  }> = [
    { path: "/events", body: t("streams.controlApi.anyJson"), key: "events" },
    ...(states.length > 0
      ? [
          {
            path: `/sources/${exampleSource}/state`,
            body: `{"state":"${states[0]?.name ?? ""}"}`,
            key: "state" as const,
          },
        ]
      : []),
    { path: "/pause", body: null, key: "pause" },
    { path: "/resume", body: null, key: "resume" },
    { path: "/restart", body: null, key: "restart" },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-1">
        <h2 className="text-sm font-medium">{t("streams.controlApi.title")}</h2>
        <HelpHint label={t("streams.controlApi.title")}>{t("streams.controlApi.help")}</HelpHint>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-fg-muted">{t("streams.controlApi.key")}</span>
          <code className="min-w-0 flex-1 truncate font-mono text-[13px]">
            {shown ? key : `${key.slice(0, 3)}${"•".repeat(16)}${key.slice(-4)}`}
          </code>
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? t("streams.controlApi.hide") : t("streams.controlApi.show")}
            title={shown ? t("streams.controlApi.hide") : t("streams.controlApi.show")}
            className="grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
          >
            {shown ? (
              <IconEyeClosed className="size-4" aria-hidden />
            ) : (
              <IconEye className="size-4" aria-hidden />
            )}
          </button>
          <CopyButton value={key} label={t("streams.controlApi.copyKey")} />
          <button
            type="button"
            onClick={() =>
              rotate.mutate(undefined, {
                onSuccess: () =>
                  toast.success(
                    t("streams.controlApi.rotated"),
                    t("streams.controlApi.rotatedDetail"),
                  ),
              })
            }
            disabled={rotate.isPending}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
          >
            <IconRefresh className="size-3.5" aria-hidden />
            {t("streams.controlApi.rotate")}
          </button>
        </div>

        <ul className="flex flex-col divide-y divide-line border-t border-line">
          {endpoints.map((endpoint) => (
            <li
              key={endpoint.key}
              className="grid gap-x-4 gap-y-1 py-2.5 last:pb-0 sm:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] sm:items-baseline"
            >
              <code className="truncate font-mono text-[13px]">
                <span className="font-semibold text-brand-text">POST</span>{" "}
                <span className="text-fg-subtle">…/_control</span>
                {endpoint.path}
              </code>
              <span className="text-sm text-fg-muted">
                {t(`streams.controlApi.endpoints.${endpoint.key}`)}
                {endpoint.body && (
                  <code className="ml-2 font-mono text-xs text-fg-subtle">{endpoint.body}</code>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <h3 className="text-sm font-medium">{t("streams.controlApi.example")}</h3>
        <div className="flex items-center gap-2">
          <div role="tablist" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
            {FORMATS.map((option) => (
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
                {option === "curl" ? "curl" : t(`streams.connection.formats.${option}`)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              void navigator.clipboard
                .writeText(snippetOf(format, url, key, stream.sample))
                .then(() => toast.success(t("console.copied")))
            }
            className="inline-flex h-8 items-center gap-2 rounded-lg border border-line px-3 text-sm font-medium transition-colors hover:bg-subtle"
          >
            <IconCopy className="size-4" aria-hidden />
            {t("console.copyCode")}
          </button>
        </div>
      </div>
      <CodeViewer
        value={
          url
            ? snippetOf(
                format,
                url,
                shown ? key : t("streams.controlApi.keyPlaceholder"),
                stream.sample,
              )
            : ""
        }
        language="text"
        label={t("streams.controlApi.example")}
        maxHeight="16rem"
      />
    </section>
  );
}
