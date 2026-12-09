import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCopy, IconEye, IconEyeClosed, IconRefresh } from "@/components/icons";
import { CopyButton } from "@/components/ui/CopyButton";
import { toast } from "@/components/ui/toast";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { mockBaseUrl, useProject } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { useWebhookAction, type WebhookDetail } from "./api";

const FORMATS = ["curl", "javascript", "python"] as const;
type Format = (typeof FORMATS)[number];
const HEADER = "X-Control-Key";
const ENDPOINTS = [
  { method: "POST", path: "/send", key: "send" },
  { method: "POST", path: "/pause", key: "pause" },
  { method: "POST", path: "/resume", key: "resume" },
  { method: "GET", path: "/deliveries", key: "deliveries" },
] as const;

const python = (value: unknown) =>
  JSON.stringify(value, null, 4)
    .replaceAll("\n", "\n    ")
    .replaceAll("true", "True")
    .replaceAll("false", "False")
    .replaceAll("null", "None");

/** The code a test runs to send an event now, with data of its own when there is any. */
function snippetOf(format: Format, url: string, key: string, data: Record<string, unknown> | null) {
  const body = data && { data };
  if (format === "curl") {
    const lines = [`curl -X POST ${url}/send`, `  -H "${HEADER}: ${key}"`];
    if (body) {
      lines.push(`  -H "Content-Type: application/json"`, `  -d '${JSON.stringify(body)}'`);
    }
    return lines.join(" \\\n");
  }
  if (format === "javascript") {
    return body
      ? `await fetch("${url}/send", {\n  method: "POST",\n  headers: { "${HEADER}": "${key}", "Content-Type": "application/json" },\n  body: JSON.stringify(${JSON.stringify(body, null, 2).replaceAll("\n", "\n  ")}),\n});`
      : `await fetch("${url}/send", {\n  method: "POST",\n  headers: { "${HEADER}": "${key}" },\n});`;
  }
  return body
    ? `import requests\n\nrequests.post(\n    "${url}/send",\n    headers={"${HEADER}": "${key}"},\n    json=${python(body)},\n)`
    : `import requests\n\nrequests.post(\n    "${url}/send",\n    headers={"${HEADER}": "${key}"},\n)`;
}

/**
 * The webhook's control endpoints for tests: its key, what each endpoint does, and code to send
 * an event, so a test can make the webhook fire at the moment it needs and check what arrived.
 */
export function ControlApi({ projectId, webhook }: { projectId: string; webhook: WebhookDetail }) {
  const { t } = useTranslation();
  const project = useProject(projectId).data;
  const rotate = useWebhookAction(projectId, webhook.id, "control-key");
  const [shown, setShown] = useState(false);
  const [format, setFormat] = useState<Format>("curl");
  const url = project ? `${mockBaseUrl(project.publicId)}/_webhooks/${webhook.id}` : "";
  const key = webhook.controlKey;
  const { manualData } = webhook.content;
  const data = Object.keys(manualData).length > 0 ? manualData : null;

  return (
    <div className="flex flex-col gap-4">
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
        {ENDPOINTS.map((endpoint) => (
          <li
            key={endpoint.key}
            className="grid gap-x-4 gap-y-1 py-2.5 last:pb-0 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-baseline"
          >
            <code className="truncate font-mono text-[13px]">
              <span className="font-semibold text-brand-text">{endpoint.method}</span>{" "}
              <span className="text-fg-subtle">…</span>
              {endpoint.path}
            </code>
            <span className="text-sm text-fg-muted">
              {t(`webhooks.settings.controlApi.endpoints.${endpoint.key}`)}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <h3 className="text-sm font-medium">{t("webhooks.settings.controlApi.example")}</h3>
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
                .writeText(snippetOf(format, url, key, data))
                .then(() => toast.success(t("console.copied")))
            }
            aria-label={t("console.copyCode")}
            title={t("console.copyCode")}
            className="grid size-8 place-items-center rounded-lg border border-line transition-colors hover:bg-subtle"
          >
            <IconCopy className="size-4" aria-hidden />
          </button>
        </div>
      </div>
      <CodeViewer
        value={
          url
            ? snippetOf(format, url, shown ? key : t("streams.controlApi.keyPlaceholder"), data)
            : ""
        }
        language="text"
        label={t("webhooks.settings.controlApi.example")}
        maxHeight="16rem"
        wrap
      />
    </div>
  );
}
