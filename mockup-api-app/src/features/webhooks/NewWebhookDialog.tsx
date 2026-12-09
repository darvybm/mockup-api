import { Dialog as DialogPrimitive } from "radix-ui";
import { useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import {
  IconBolt,
  IconClock,
  IconClose,
  IconPlus,
  NavResources,
  NavStreams,
} from "@/components/icons";
import type { IconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { IconChoice } from "@/features/projects/AppearancePickers";
import { useRecords, useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import {
  useCreateWebhook,
  type WebhookResourceEvent,
  type WebhookSummary,
  type WebhookTrigger,
} from "./api";

type Kind = WebhookTrigger["kind"];
type Unit = "seconds" | "minutes" | "hours";

const KINDS: readonly Kind[] = ["RESOURCE", "STREAM", "SCHEDULE", "MANUAL"];
const KIND_ICONS = {
  RESOURCE: NavResources,
  STREAM: NavStreams,
  SCHEDULE: IconClock,
  MANUAL: IconBolt,
} as const;
const EVENTS: readonly WebhookResourceEvent[] = ["CREATED", "UPDATED", "DELETED"];
const UNITS: readonly Unit[] = ["seconds", "minutes", "hours"];
const UNIT_SECONDS = { seconds: 1, minutes: 60, hours: 3600 } as const;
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
/** Every stream event, whatever its type. */
const ANY = "*";
/** A schedule sends at most every 10 seconds, at least once a week. */
const EVERY_MIN = 10;
const EVERY_MAX = 7 * 24 * 3600;

const isHttpUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/** When a webhook is sent, as radio cards. */
function KindCards({ value, onChange }: { value: Kind; onChange: (kind: Kind) => void }) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("webhooks.create.when")}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {KINDS.map((kind) => {
          const Icon = KIND_ICONS[kind];
          const selected = kind === value;
          return (
            <label
              key={kind}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                selected ? "border-brand bg-brand-soft/40" : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name="webhook-kind"
                value={kind}
                checked={selected}
                onChange={() => onChange(kind)}
                className="sr-only"
              />
              <Icon
                className={cn(
                  "mt-0.5 size-[18px] shrink-0",
                  selected ? "text-brand-text" : "text-fg-subtle",
                )}
                aria-hidden
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-fg">
                  {t(`webhooks.create.kinds.${kind}.label`)}
                </span>
                <span className="text-xs text-fg-muted">
                  {t(`webhooks.create.kinds.${kind}.description`)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The request the app will receive, as the webhook would send it now: the method and address,
 * the headers and the body, with the data of what triggers it.
 */
function RequestPreview({
  url,
  type,
  data,
}: {
  url: string;
  type: string;
  data: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  // One id and moment for as long as the dialog is open, so the preview does not jump.
  const [stamp] = useState(() => ({
    id: `evt_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`,
    at: new Date(),
  }));
  const body = { id: stamp.id, type, created: stamp.at.toISOString(), data };
  const headers: [string, string][] = [
    ["Content-Type", "application/json"],
    ["User-Agent", "MockupAPI-Webhooks/1.0"],
    ["X-Mockup-Event", type],
    ["X-Mockup-Signature", `t=${Math.floor(stamp.at.getTime() / 1000)},v1=5f3a…c91e`],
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
  const resourceList = useResources(projectId).data ?? [];
  const streamList = useStreams(projectId).data ?? [];
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<IconKey>("bell");
  const [url, setUrl] = useState("");
  const [kindChosen, setKind] = useState<Kind | null>(null);
  const [resourceId, setResourceId] = useState<string | null>(null);
  const [events, setEvents] = useState<WebhookResourceEvent[]>(["CREATED"]);
  const [streamId, setStreamId] = useState<string | null>(null);
  const [eventType, setEventType] = useState(ANY);
  const [every, setEvery] = useState(1);
  const [unit, setUnit] = useState<Unit>("hours");
  const [active, setActive] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  // Until chosen, it starts from what the project has.
  const kind: Kind =
    kindChosen ??
    (resourceList.length > 0 ? "RESOURCE" : streamList.length > 0 ? "STREAM" : "SCHEDULE");
  const resource = resourceList.find((candidate) => candidate.id === resourceId) ?? resourceList[0];
  const stream = streamList.find((candidate) => candidate.id === streamId) ?? streamList[0];
  const record = useRecords(
    projectId,
    resource?.id ?? "",
    { page: 0, size: 1, q: "" },
    kind === "RESOURCE" && resource !== undefined,
  ).data?.content[0];
  const everySeconds = every * UNIT_SECONDS[unit];
  const streamTypes = stream
    ? [...new Set([stream.eventName, ...stream.notices.map((notice) => notice.name)])]
    : [];

  const trigger: WebhookTrigger | null = (() => {
    switch (kind) {
      case "RESOURCE": {
        return resource && events.length > 0
          ? { kind, resourcePath: resource.basePath, events }
          : null;
      }
      case "STREAM": {
        return stream
          ? { kind, streamId: stream.id, eventType: eventType === ANY ? null : eventType }
          : null;
      }
      case "SCHEDULE": {
        return Number.isInteger(everySeconds) &&
          everySeconds >= EVERY_MIN &&
          everySeconds <= EVERY_MAX
          ? { kind, everySeconds }
          : null;
      }
      case "MANUAL": {
        break;
      }
    }
    return { kind: "MANUAL" };
  })();

  // What the preview sends: the type of event and the data of what triggers it.
  const preview = useMemo((): { type: string; data: Record<string, unknown> } => {
    switch (kind) {
      case "RESOURCE": {
        const slug = (resource?.basePath ?? "/records").slice(1).replaceAll("/", ".");
        return {
          type: `${slug}.${(events[0] ?? "CREATED").toLowerCase()}`,
          data: record ?? {},
        };
      }
      case "STREAM": {
        const type = eventType === ANY ? (stream?.eventName ?? "update") : eventType;
        // With notices, the stream's own type field already says which event it is.
        const sample = !stream
          ? {}
          : stream.notices.length > 0
            ? { ...stream.sample, [stream.typeField]: type }
            : stream.sample;
        return { type, data: sample };
      }
      case "SCHEDULE": {
        return { type: "schedule.tick", data: { everySeconds } };
      }
      case "MANUAL": {
        break;
      }
    }
    return { type: "manual.sent", data: {} };
  }, [kind, resource, events, record, eventType, stream, everySeconds]);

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
    if (!name.trim() || !isHttpUrl(url.trim()) || !trigger) return;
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

  const toggleEvent = (option: WebhookResourceEvent) =>
    setEvents((current) =>
      current.includes(option)
        ? current.filter((candidate) => candidate !== option)
        : EVENTS.filter((candidate) => candidate === option || current.includes(candidate)),
    );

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

              <KindCards value={kind} onChange={setKind} />

              {kind === "RESOURCE" &&
                (resourceList.length === 0 ? (
                  <p className="text-sm text-fg-muted">{t("webhooks.create.noResources")}</p>
                ) : (
                  <div className="flex flex-col gap-5">
                    <Field label={t("webhooks.create.resource")}>
                      {(control) => (
                        <Select
                          {...control}
                          value={resource?.id ?? ""}
                          onValueChange={setResourceId}
                          options={resourceList.map((candidate) => ({
                            value: candidate.id,
                            label: `${candidate.name}  ${candidate.basePath}`,
                          }))}
                          size="lg"
                          className="rounded-xl"
                        />
                      )}
                    </Field>
                    <fieldset className="flex flex-col gap-2">
                      <legend className="mb-2 text-sm font-medium">
                        {t("webhooks.create.events")}
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {EVENTS.map((option) => {
                          const on = events.includes(option);
                          return (
                            <label
                              key={option}
                              className={cn(
                                "flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm transition-colors",
                                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                                on
                                  ? "border-brand bg-brand-soft/40 font-medium text-fg"
                                  : "border-line text-fg-muted hover:border-line-strong",
                              )}
                            >
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={() => toggleEvent(option)}
                                className="sr-only"
                              />
                              {t(`webhooks.create.eventNames.${option}`)}
                            </label>
                          );
                        })}
                      </div>
                      {submitted && events.length === 0 && (
                        <p className="text-xs text-danger">{t("webhooks.create.noEvents")}</p>
                      )}
                    </fieldset>
                  </div>
                ))}

              {kind === "STREAM" &&
                (streamList.length === 0 ? (
                  <p className="text-sm text-fg-muted">{t("webhooks.create.noStreams")}</p>
                ) : (
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Field label={t("webhooks.create.stream")}>
                      {(control) => (
                        <Select
                          {...control}
                          value={stream?.id ?? ""}
                          onValueChange={(next) => {
                            setStreamId(next);
                            setEventType(ANY);
                          }}
                          options={streamList.map((candidate) => ({
                            value: candidate.id,
                            label: candidate.name,
                          }))}
                          size="lg"
                          className="rounded-xl"
                        />
                      )}
                    </Field>
                    <Field label={t("webhooks.create.eventType")}>
                      {(control) => (
                        <Select
                          {...control}
                          value={eventType}
                          onValueChange={setEventType}
                          options={[
                            { value: ANY, label: t("webhooks.create.anyEvent") },
                            ...streamTypes.map((type) => ({ value: type, label: type })),
                          ]}
                          size="lg"
                          className="rounded-xl"
                        />
                      )}
                    </Field>
                  </div>
                ))}

              {kind === "SCHEDULE" && (
                <Field
                  label={t("webhooks.create.every")}
                  error={
                    submitted && trigger === null ? t("webhooks.create.everyInvalid") : undefined
                  }
                >
                  {(control) => (
                    <div className="flex items-center gap-2">
                      <div className="w-28">
                        <NumberInput
                          id={control.id}
                          value={every}
                          onChange={setEvery}
                          min={1}
                          max={EVERY_MAX}
                          invalid={submitted && trigger === null}
                        />
                      </div>
                      <SegmentedControl
                        legend={t("webhooks.create.unit")}
                        name="webhook-unit"
                        value={unit}
                        onChange={setUnit}
                        options={UNITS.map((option) => ({
                          value: option,
                          label: t(`webhooks.create.units.${option}`),
                        }))}
                      />
                    </div>
                  )}
                </Field>
              )}

              {kind === "MANUAL" && (
                <p className="text-sm text-fg-muted">{t("webhooks.create.manualHint")}</p>
              )}
            </div>

            <div className="flex flex-col gap-5">
              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                {t("webhooks.create.startActive")}
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
              <RequestPreview url={url.trim()} type={preview.type} data={preview.data} />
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
