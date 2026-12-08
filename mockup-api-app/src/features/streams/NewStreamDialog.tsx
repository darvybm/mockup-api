import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus, NavResources, TabFields } from "@/components/icons";
import type { IconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { FilterPills } from "@/components/ui/FilterPills";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Sparkline } from "@/components/ui/Sparkline";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { IconChoice } from "@/features/projects/AppearancePickers";
import { useRecords, useResources } from "@/features/resources/api";
import { BASE_PATH, suggestPath } from "@/features/resources/resource-fields";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

import { useCreateStream } from "./api";
import { NUMBER } from "./stream-format";
import { useLiveSeries, useWidth } from "./stream-live";
import {
  COUNT_SIGNAL,
  eventOfRecord,
  seriesOf,
  STREAM_TEMPLATES,
  TEMPLATE_KEYS,
  type StreamTemplate,
} from "./stream-templates";

type Source = Schemas["StreamSource"];
type Channel = Schemas["StreamChannel"];
type Mode = Schemas["StreamResourceMode"];
type RateUnit = "second" | "minute";

const SOURCES = ["FIELDS", "RESOURCE"] as const satisfies readonly Source[];
const SOURCE_ICON = { FIELDS: TabFields, RESOURCE: NavResources } as const;
const MODES = ["NEW", "CHANGES", "SAMPLE"] as const satisfies readonly Mode[];
const COMMON_STREAM_ICONS: readonly IconKey[] = [
  "chart",
  "temperature",
  "trading",
  "bank",
  "truck",
];
/** Up to 1000 events a second, and up to 1000 entities at once. */
const MAX_PER_SECOND = 1000;
const MAX_PER_MINUTE = 60_000;
const MAX_ENTITIES = 1000;
const PREVIEW_POINTS = 40;

/**
 * The chart and one event of the stream being set up. It restarts when what it shows changes,
 * so a new template or resource gets a fresh series.
 */
function StreamPreview({
  values,
  running,
  eventsPerMinute,
  sample,
  unit,
}: {
  values: number[];
  running: boolean;
  eventsPerMinute: number;
  sample: Record<string, unknown> | undefined;
  unit: string | null;
}) {
  const { t } = useTranslation();
  const live = useLiveSeries(values, running, eventsPerMinute);
  const [chartRef, width] = useWidth<HTMLDivElement>();
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-canvas/60 p-3">
      <div ref={chartRef} className="h-12">
        {width > 0 && (
          <Sparkline
            values={live}
            labels={live.map(() => t("streams.create.preview"))}
            formatValue={(value) => `${NUMBER.format(value)}${unit ? ` ${unit}` : ""}`}
            label={t("streams.create.preview")}
            width={width}
            height={48}
            scale="range"
            muted={!running}
          />
        )}
      </div>
      <pre className="max-h-40 overflow-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-fg-muted">
        {sample ? JSON.stringify(sample, null, 2) : "…"}
      </pre>
    </div>
  );
}

/**
 * "New stream": its name, path and icon, where its events come from (a template of its own fields
 * or one of the project's resources) and, on the right, how they are sent: channel, rate,
 * entities, whether it starts running, and a live preview.
 */
export function NewStreamDialog({
  projectId,
  onCreated,
}: {
  projectId: string;
  onCreated: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateStream(projectId);
  const resources = useResources(projectId);
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [pathEdited, setPathEdited] = useState(false);
  const [pathTaken, setPathTaken] = useState(false);
  const [icon, setIcon] = useState<IconKey>("chart");
  const [iconEdited, setIconEdited] = useState(false);
  const [source, setSource] = useState<Source>("FIELDS");
  const [template, setTemplate] = useState<StreamTemplate>("BLANK");
  const [resourceId, setResourceId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("CHANGES");
  const [channel, setChannel] = useState<Channel>("SSE");
  const [rate, setRate] = useState(1);
  const [rateUnit, setRateUnit] = useState<RateUnit>("second");
  const [entities, setEntities] = useState(1);
  const [startRunning, setStartRunning] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const resourceList = resources.data ?? [];
  const resource = resourceList.find((candidate) => candidate.id === resourceId) ?? resourceList[0];
  const firstRecord = useRecords(
    projectId,
    resource?.id ?? "",
    { page: 0, size: 1, q: "" },
    source === "RESOURCE" && resource !== undefined,
  );
  const record = firstRecord.data?.content[0];

  const spec = STREAM_TEMPLATES[template];
  const fromResource = source === "RESOURCE";
  const basePath = pathEdited ? path : name.trim() ? suggestPath(name) : "";
  const eventsPerMinute = rateUnit === "second" ? rate * 60 : rate;
  const maxRate = rateUnit === "second" ? MAX_PER_SECOND : MAX_PER_MINUTE;
  const previewKey = fromResource ? `resource-${resource?.id}-${mode}` : `template-${template}`;
  const [preview, setPreview] = useState({
    key: previewKey,
    values: seriesOf(spec.signal, PREVIEW_POINTS),
  });
  if (preview.key !== previewKey) {
    setPreview({
      key: previewKey,
      values: seriesOf(fromResource ? COUNT_SIGNAL : spec.signal, PREVIEW_POINTS),
    });
  }

  const pickTemplate = (next: StreamTemplate) => {
    const chosen = STREAM_TEMPLATES[next];
    setTemplate(next);
    if (!iconEdited) setIcon(chosen.icon);
    // Rate and entities follow the template, in the unit that reads best.
    if (chosen.eventsPerMinute >= 60) {
      setRate(Math.round(chosen.eventsPerMinute / 60));
      setRateUnit("second");
    } else {
      setRate(chosen.eventsPerMinute);
      setRateUnit("minute");
    }
    setEntities(chosen.entityCount);
  };

  const nameError = submitted && !name.trim() ? t("errors.required") : undefined;
  const pathError = pathTaken
    ? t("streams.create.pathTaken")
    : !submitted
      ? undefined
      : !basePath
        ? t("errors.required")
        : !BASE_PATH.test(basePath)
          ? t("streams.create.invalidPath")
          : undefined;
  const rateValid = Number.isInteger(rate) && rate >= 1 && rate <= maxRate;
  const entitiesValid = Number.isInteger(entities) && entities >= 1 && entities <= MAX_ENTITIES;
  const resourceError =
    submitted && fromResource && !resource ? t("streams.create.noResources") : undefined;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || !BASE_PATH.test(basePath) || !rateValid) return;
    if (!fromResource && !entitiesValid) return;
    if (fromResource && !resource) return;
    create.mutate(
      {
        name: name.trim(),
        icon,
        path: basePath,
        channel,
        status: startRunning ? "RUNNING" : "PAUSED",
        source,
        template: fromResource ? null : template,
        resourcePath: fromResource ? (resource?.basePath ?? null) : null,
        resourceMode: fromResource ? mode : null,
        eventsPerMinute,
        entityCount: fromResource ? 1 : entities,
      },
      {
        onSuccess: (stream) => {
          toast.success(t("streams.create.created"), stream.path);
          onCreated();
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) setPathTaken(true);
        },
      },
    );
  };

  const error = create.error;
  const generalError =
    error instanceof ApiError && error.status !== 409
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;
  const sample = fromResource ? (record ? eventOfRecord(record, mode) : undefined) : spec.sample;

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-5xl -translate-1/2 flex-col overflow-hidden rounded-2xl bg-surface shadow-overlay data-[state=open]:animate-pop-in">
        <form
          id="new-stream"
          noValidate
          onSubmit={onSubmit}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
                <span aria-hidden className="inline-flex gap-[3px]">
                  <span className="size-1 rounded-full bg-brand" />
                  <span className="size-1 rounded-full bg-brand/70" />
                  <span className="size-1 rounded-full bg-brand/40" />
                </span>
                {t("nav.streams")}
              </span>
              <DialogPrimitive.Title className="text-2xl font-bold tracking-[-0.03em]">
                {t("streams.create.title")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {t("streams.create.title")}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              className="-mt-1 -mr-2 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              aria-label={t("common.close")}
            >
              <IconClose className="size-4" />
            </DialogPrimitive.Close>
          </div>

          {generalError && <Alert tone="danger">{generalError}</Alert>}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-5">
              <Field label={t("streams.create.name")} error={nameError}>
                {(control) => (
                  <Input
                    {...control}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("streams.create.namePlaceholder")}
                    autoComplete="off"
                    maxLength={100}
                    className="h-11 rounded-xl"
                  />
                )}
              </Field>

              <Field label={t("streams.create.path")} error={pathError}>
                {(control) => (
                  <div className="flex h-11 items-center overflow-hidden rounded-xl border border-line bg-surface font-mono text-sm transition-colors focus-within:border-brand has-aria-invalid:border-danger">
                    <input
                      {...control}
                      value={basePath}
                      onChange={(event) => {
                        setPathEdited(true);
                        setPathTaken(false);
                        setPath(event.target.value);
                      }}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="/humedad"
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-fg outline-none placeholder:text-fg-subtle"
                    />
                  </div>
                )}
              </Field>

              <IconChoice
                value={icon}
                common={COMMON_STREAM_ICONS}
                onChange={(next) => {
                  setIconEdited(true);
                  setIcon(next);
                }}
                name="stream-icon"
              />

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">{t("streams.create.origin")}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {SOURCES.map((option) => {
                    const Icon = SOURCE_ICON[option];
                    const selected = option === source;
                    return (
                      <label
                        key={option}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                          selected
                            ? "border-brand bg-brand-soft/40"
                            : "border-line hover:border-line-strong",
                        )}
                      >
                        <input
                          type="radio"
                          name="stream-source"
                          value={option}
                          checked={selected}
                          onChange={() => setSource(option)}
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
                            {t(`streams.create.origins.${option}.label`)}
                          </span>
                          <span className="text-xs text-fg-muted">
                            {t(`streams.create.origins.${option}.description`)}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {fromResource ? (
                <div className="flex flex-col gap-5">
                  <Field label={t("streams.create.resource")} error={resourceError}>
                    {(control) =>
                      resourceList.length === 0 ? (
                        <p className="text-sm text-fg-muted">{t("streams.create.noResources")}</p>
                      ) : (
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
                      )
                    }
                  </Field>
                  <div className="flex flex-col gap-2">
                    <span aria-hidden className="text-sm font-medium">
                      {t("streams.create.mode")}
                    </span>
                    <div className="flex">
                      <SegmentedControl
                        legend={t("streams.create.mode")}
                        name="stream-mode"
                        value={mode}
                        onChange={setMode}
                        options={MODES.map((option) => ({
                          value: option,
                          label: t(`streams.create.modes.${option}`),
                        }))}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <span aria-hidden className="text-sm font-medium">
                    {t("streams.create.template")}
                  </span>
                  <FilterPills
                    legend={t("streams.create.template")}
                    name="stream-template"
                    value={template}
                    onChange={pickTemplate}
                    size="sm"
                    options={TEMPLATE_KEYS.map((option) => ({
                      value: option,
                      label: t(`streams.create.templates.${option}`),
                    }))}
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-5 md:border-l md:border-line md:pl-6">
              <div className="flex flex-col gap-2">
                <span aria-hidden className="text-sm font-medium">
                  {t("streams.create.channel")}
                </span>
                <div className="flex">
                  <SegmentedControl
                    legend={t("streams.create.channel")}
                    name="stream-channel"
                    value={channel}
                    onChange={setChannel}
                    options={(["SSE", "WEBSOCKET"] as const).map((option) => ({
                      value: option,
                      label: t(`streams.channel.${option}`),
                    }))}
                  />
                </div>
              </div>

              <Field
                label={t("streams.create.rate")}
                error={
                  submitted && !rateValid
                    ? t("streams.create.between", { max: NUMBER.format(maxRate) })
                    : undefined
                }
              >
                {(control) => (
                  <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
                    <NumberInput
                      id={control.id}
                      value={rate}
                      onChange={setRate}
                      min={1}
                      max={maxRate}
                      invalid={submitted && !rateValid}
                    />
                    <Select
                      value={rateUnit}
                      onValueChange={setRateUnit}
                      aria-label={t("streams.create.rateUnit")}
                      options={[
                        { value: "second", label: t("streams.create.perSecond") },
                        { value: "minute", label: t("streams.create.perMinute") },
                      ]}
                    />
                  </div>
                )}
              </Field>

              {!fromResource && (
                <Field
                  label={t("streams.create.entities")}
                  error={
                    submitted && !entitiesValid
                      ? t("streams.create.between", { max: NUMBER.format(MAX_ENTITIES) })
                      : undefined
                  }
                >
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={entities}
                      onChange={setEntities}
                      min={1}
                      max={MAX_ENTITIES}
                      invalid={submitted && !entitiesValid}
                    />
                  )}
                </Field>
              )}

              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                {t("streams.create.startRunning")}
                <Switch checked={startRunning} onCheckedChange={setStartRunning} />
              </label>

              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-fg-subtle uppercase">
                  {t("streams.create.preview")}
                </span>
                <StreamPreview
                  key={preview.key}
                  values={preview.values}
                  running={startRunning}
                  eventsPerMinute={rateValid ? eventsPerMinute : 60}
                  sample={sample}
                  unit={fromResource ? null : spec.unit}
                />
              </div>
            </div>
          </div>
        </form>

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <DialogPrimitive.Close className="h-10 rounded-xl border border-line px-4 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:bg-subtle">
            {t("common.cancel")}
          </DialogPrimitive.Close>
          <button
            type="submit"
            form="new-stream"
            disabled={create.isPending}
            className="group inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconPlus
              className="size-4 transition-transform duration-300 group-hover:rotate-90"
              aria-hidden
            />
            {t("streams.create.submit")}
          </button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
