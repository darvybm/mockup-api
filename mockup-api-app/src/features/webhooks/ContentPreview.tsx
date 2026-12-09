import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconRefresh, IconSuccess } from "@/components/icons";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

import type { TriggerSample } from "./use-trigger-sample";
import { previewOf, variantFor, type WebhookVariant } from "./webhook-content";

type View = "request" | "data";

/** A signature that looks like one; the real one is computed when it is sent. */
const DIGEST = "5f3a9d0c…c91e";

/** The headers a delivery carries, as the preview shows them. */
function headersOf(
  content: Schemas["WebhookContent"],
  signature: Schemas["WebhookSignature"],
  type: string,
  at: Date,
): [string, string][] {
  const headers: [string, string][] = [
    ["Content-Type", "application/json"],
    ["User-Agent", "MockupAPI-Webhooks/1.0"],
    ["X-Mockup-Event", type],
    ...Object.entries(content.headers),
  ];
  if (signature.enabled) {
    const stamp = Math.floor(at.getTime() / 1000);
    headers.push([
      signature.header,
      signature.style === "PREFIXED"
        ? `sha256=${DIGEST}`
        : signature.style === "PLAIN"
          ? DIGEST
          : `t=${stamp},v1=${DIGEST}`,
    ]);
  }
  return headers;
}

/**
 * The request as it reaches the app for an example of what triggers the webhook: the tab being
 * edited, with a line saying whether the example would send it, and the example's data.
 */
export function ContentPreview({
  content,
  sample,
  selected,
  url,
  method,
  signature,
}: {
  content: Schemas["WebhookContent"];
  sample: TriggerSample;
  /** The variant being edited, or null for the webhook's own event. */
  selected: WebhookVariant | null;
  url: string;
  method: Schemas["WebhookDelivery"]["method"];
  signature: Schemas["WebhookSignature"];
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("request");
  const preview = previewOf(content, sample, selected);
  const sent = variantFor(content, sample.data);
  const sendsThis = (sent?.id ?? null) === (selected?.id ?? null);
  const headers = headersOf(content, signature, preview.type, sample.at);

  return (
    <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-32">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("webhooks.content.preview.title")}</h3>
        <div className="flex items-center gap-2">
          {sample.canVary && (
            <button
              type="button"
              onClick={sample.next}
              className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconRefresh className="size-4" aria-hidden />
              {t("webhooks.content.preview.another")}
            </button>
          )}
          <SegmentedControl
            legend={t("webhooks.content.preview.title")}
            name="webhook-preview-view"
            value={view}
            onChange={setView}
            options={[
              { value: "request", label: t("webhooks.content.preview.request") },
              { value: "data", label: t("webhooks.content.preview.data") },
            ]}
          />
        </div>
      </div>

      {content.variants.length > 0 && (
        <p
          className={cn(
            "flex items-center gap-2 text-sm",
            sendsThis ? "text-success" : "text-fg-muted",
          )}
        >
          {sendsThis && <IconSuccess className="size-4 shrink-0" aria-hidden />}
          {sendsThis
            ? t("webhooks.content.preview.sendsThis")
            : t("webhooks.content.preview.sendsOther", {
                name: sent?.name ?? t("webhooks.content.default"),
              })}
        </p>
      )}

      {view === "request" ? (
        <div className="overflow-hidden rounded-xl border border-line bg-surface font-mono text-xs leading-relaxed">
          <p className="flex gap-2 border-b border-line px-3 py-2.5">
            <span className="font-semibold text-brand-text">{method}</span>
            <span className="min-w-0 truncate text-fg">{url}</span>
          </p>
          <dl className="flex flex-col gap-0.5 border-b border-line px-3 py-2.5">
            {headers.map(([name, value]) => (
              <div key={name} className="flex min-w-0 gap-1.5">
                <dt className="shrink-0 text-fg-subtle">{name}:</dt>
                <dd className="truncate text-fg-muted">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="[&_.cm-editor]:rounded-none [&>div]:rounded-none [&>div]:border-0">
            <CodeViewer
              value={preview.body}
              language="json"
              label={t("webhooks.content.preview.body")}
              maxHeight="28rem"
              wrap
            />
          </div>
        </div>
      ) : Object.keys(sample.data).length > 0 ? (
        <CodeViewer
          value={JSON.stringify(sample.data, null, 2)}
          language="json"
          label={t("webhooks.content.preview.data")}
          maxHeight="32rem"
          wrap
        />
      ) : (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">
          {t("webhooks.content.preview.noData")}
        </p>
      )}
    </aside>
  );
}
