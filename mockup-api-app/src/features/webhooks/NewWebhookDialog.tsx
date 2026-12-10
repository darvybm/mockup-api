import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";
import type { IconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { IconChoice } from "@/features/projects/AppearancePickers";
import { useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";

import { useCreateWebhook, type WebhookSummary, type WebhookTrigger } from "./api";
import { TriggerEditor } from "./TriggerEditor";
import { useTriggerSample, type TriggerSample } from "./use-trigger-sample";
import { defaultEventType, triggerOf, triggerProblem } from "./webhook-trigger";
import { isHttpUrl } from "./webhook-format";

const COMMON_WEBHOOK_ICONS: readonly IconKey[] = [
  "bell",
  "send",
  "payments",
  "package",
  "chat",
  "mail",
  "integration",
  "workflow",
];
const NO_DATA = {};

/**
 * The request the app will receive, as the webhook would send it now: the method and address,
 * the headers and the body, with the data of what triggers it.
 */
function RequestPreview({
  url,
  type,
  sample,
}: {
  url: string;
  type: string;
  sample: TriggerSample;
}) {
  const { t } = useTranslation();
  const body = { id: sample.id, type, created: sample.at.toISOString(), data: sample.data };
  const headers: [string, string][] = [
    ["Content-Type", "application/json"],
    ["User-Agent", "MockupAPI-Webhooks/1.0"],
    ["X-Mockup-Event", type],
    ["X-Mockup-Signature", `t=${Math.floor(sample.at.getTime() / 1000)},v1=5f3a…c91e`],
  ];
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-semibold text-fg">{t("webhooks.create.preview")}</span>
      <div className="overflow-hidden rounded-xl border border-line bg-canvas/60 font-mono text-xs leading-relaxed">
        <p className="flex gap-2 border-b border-line px-3 py-2.5">
          <span className="font-semibold text-brand-text">POST</span>
          <span className="min-w-0 truncate text-fg">{url || t("webhooks.create.urlMissing")}</span>
        </p>
        <dl className="flex flex-col gap-0.5 border-b border-line px-3 py-2.5">
          {headers.map(([name, value]) => (
            <div key={name} className="flex min-w-0 gap-1.5">
              <dt className="shrink-0 text-fg-subtle">{name}:</dt>
              <dd className="truncate text-fg-muted">{value}</dd>
            </div>
          ))}
        </dl>
        <pre className="max-h-72 overflow-auto px-3 py-2.5 whitespace-pre-wrap text-fg-muted">
          {JSON.stringify(body, null, 2)}
        </pre>
      </div>
    </div>
  );
}

/**
 * Creates a webhook: what it is called, where it goes and when it is sent. What it carries, its
 * signature, retries and chaos are set on its page.
 */
export function NewWebhookDialog({
  projectId,
  onCreated,
}: {
  projectId: string;
  onCreated: (webhook: WebhookSummary) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateWebhook(projectId);
  const resources = useResources(projectId).data ?? [];
  const streams = useStreams(projectId).data ?? [];
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<IconKey>("bell");
  const [url, setUrl] = useState("");
  const [chosen, setTrigger] = useState<WebhookTrigger | null>(null);
  const [active, setActive] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  // Until chosen, it starts from what the project has.
  const trigger =
    chosen ??
    triggerOf(
      resources.length > 0 ? "RESOURCE" : streams.length > 0 ? "STREAM" : "SCHEDULE",
      resources,
      streams,
    );
  const sample = useTriggerSample(projectId, trigger, NO_DATA);

  const nameError = submitted && !name.trim() ? t("errors.required") : undefined;
  const urlError =
    submitted && !isHttpUrl(url.trim()) ? t("webhooks.create.invalidUrl") : undefined;
  const generalError =
    create.error instanceof ApiError
      ? create.error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (create.error.detail ?? t("errors.unexpected"))
      : undefined;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || !isHttpUrl(url.trim()) || triggerProblem(trigger)) return;
    create.mutate(
      {
        name: name.trim(),
        icon,
        url: url.trim(),
        trigger,
        status: active ? "ACTIVE" : "PAUSED",
      },
      {
        onSuccess: (webhook) => {
          toast.success(t("webhooks.create.created", { name: webhook.name }));
          onCreated(webhook);
        },
      },
    );
  };

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-5xl -translate-1/2 flex-col overflow-hidden rounded-2xl bg-surface shadow-overlay data-[state=open]:animate-pop-in">
        <form
          id="new-webhook"
          noValidate
          onSubmit={onSubmit}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <DialogPrimitive.Title className="text-2xl font-bold tracking-[-0.03em]">
              {t("webhooks.create.title")}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {t("webhooks.create.title")}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              className="-mt-1 -mr-2 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              aria-label={t("common.close")}
            >
              <IconClose className="size-4" />
            </DialogPrimitive.Close>
          </div>

          {generalError && <Alert tone="danger">{generalError}</Alert>}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-5">
              <Field label={t("webhooks.create.name")} error={nameError}>
                {(control) => (
                  <Input
                    {...control}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("webhooks.create.namePlaceholder")}
                    autoComplete="off"
                    maxLength={100}
                    className="h-11 rounded-xl"
                  />
                )}
              </Field>

              <Field label={t("webhooks.create.url")} error={urlError}>
                {(control) => (
                  <Input
                    {...control}
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                    placeholder="http://localhost:3000/webhooks"
                    spellCheck={false}
                    autoComplete="off"
                    inputMode="url"
                    className="h-11 rounded-xl font-mono"
                  />
                )}
              </Field>

              <IconChoice
                value={icon}
                common={COMMON_WEBHOOK_ICONS}
                onChange={setIcon}
                name="webhook-icon"
              />

              <TriggerEditor
                value={trigger}
                onChange={setTrigger}
                projectId={projectId}
                showErrors={submitted}
                name="new-webhook"
              />
            </div>

            <div className="flex flex-col gap-5">
              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                {t("webhooks.create.startActive")}
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
              <RequestPreview url={url.trim()} type={defaultEventType(trigger)} sample={sample} />
            </div>
          </div>
        </form>

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <DialogPrimitive.Close className="h-10 rounded-xl border border-line px-4 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:bg-subtle">
            {t("common.cancel")}
          </DialogPrimitive.Close>
          <button
            type="submit"
            form="new-webhook"
            disabled={create.isPending}
            className="group inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconPlus
              className="size-4 transition-transform duration-300 group-hover:rotate-90"
              aria-hidden
            />
            {t("webhooks.create.submit")}
          </button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
