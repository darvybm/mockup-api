import { useDeferredValue, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  IconArrowRight,
  IconCheck,
  IconRefresh,
  NavResources,
  TabSource,
} from "@/components/icons";
import { buttonClasses } from "@/components/ui/button-classes";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import {
  useRecords,
  useResource,
  useResources,
  type ResourceSummary,
} from "@/features/resources/api";
import { FieldsEditor } from "@/features/resources/FieldsEditor";
import { SourceLabel, type LinkOption } from "@/features/resources/GeneratorPicker";
import { STREAM_GENERATORS } from "@/features/resources/generators";
import { hasFieldErrors, type ResourceField } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import { textOf } from "@/lib/values";

import { useStreamPreview, useStreamSources, type StreamDetail, type StreamSchema } from "./api";
import { Notices } from "./Notices";
import { useOnlyIn } from "./only-in";
import { ReplayEditor } from "./Replay";
import { SourceCards } from "./SourceCards";
import { fieldOfLink, isLinked, linksOf, type LinkKind, type SourceLink } from "./source-links";
import { pinnedOf, sourceId, sourceSeed, stateSeries, type StreamEmitter } from "./stream-emitter";
import { followFields, stateAt } from "./stream-events";
import { NUMBER } from "./stream-format";
import { eventOfRecord } from "./stream-templates";

type Mode = Schemas["StreamResourceMode"];

const MODES = ["NEW", "CHANGES", "SAMPLE"] as const satisfies readonly Mode[];
/** The chart's option for counting events instead of following a field. */
const COUNT = "__count";

const numericNames = (fields: ResourceField[]) =>
  fields
    .filter((field) => field.type === "NUMBER" || field.type === "INTEGER")
    .map((field) => field.name)
    .filter(Boolean);

/** A schema whose chart field is still one of its numeric fields, or none. */
function withValidChart(schema: StreamSchema, fields: ResourceField[]): StreamSchema {
  return schema.chartField && numericNames(fields).includes(schema.chartField)
    ? schema
    : { ...schema, chartField: null };
}

/** The resource a schema reads, among the project's. */
const resourceOf = (schema: StreamSchema, resources: ResourceSummary[]) =>
  schema.source === "RESOURCE"
    ? resources.find((resource) => resource.basePath === schema.resourcePath)
    : undefined;

/** A resource's fields, one row each, to read but not to change here. */
function ReadOnlyFields({
  fields,
  siblings,
}: {
  fields: ResourceField[];
  siblings: ResourceSummary[];
}) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-2">
      {fields.map((field) => (
        <li
          key={field.name}
          className="grid grid-cols-[minmax(0,1fr)_7rem_minmax(0,1.4fr)] items-center gap-3 rounded-xl bg-surface px-4 py-2.5 shadow-card"
        >
          <span className="truncate font-mono text-sm">{field.name}</span>
          <span className="text-sm text-fg-muted">{t(`resources.types.${field.type}`)}</span>
          <SourceLabel field={field} siblings={siblings} />
        </li>
      ))}
    </ul>
  );
}

/** The example source: the first one, as the source tab shows it first. */
const EXAMPLE_SEED = 0;

/**
 * What of the source fields can take, each with its value in the example source: its id, its
 * traits as the server makes them, and its state values now.
 */
function useLinkOptions(projectId: string, emitter: StreamEmitter): LinkOption[] {
  const { t } = useTranslation();
  // The first source as the stream makes it, with what was set by hand for it.
  const traits = useStreamSources(
    projectId,
    { emitter, entityCount: 1, page: EXAMPLE_SEED, size: 1 },
    emitter.traits.length > 0,
  ).data?.content[0]?.values;
  const exampleOf = (link: SourceLink) => {
    if (link.kind === "id") return sourceId(emitter, EXAMPLE_SEED);
    if (link.kind === "status") return stateAt(emitter, EXAMPLE_SEED, 0)?.name;
    if (link.kind === "trait") {
      const value = link.name === null ? undefined : traits?.[link.name];
      return value === undefined ? undefined : textOf(value);
    }
    const state = emitter.state.find((value) => value.name === link.name);
    if (!state) return undefined;
    const now =
      stateSeries(
        state,
        sourceSeed(EXAMPLE_SEED, emitter.seed),
        pinnedOf(emitter, EXAMPLE_SEED)[state.name],
      )[0] ?? 0;
    return `${NUMBER.format(now)}${state.unit ? ` ${state.unit}` : ""}`;
  };
  return linksOf(emitter).map((link) => ({
    id: `${link.generator}:${link.name ?? ""}`,
    label:
      link.name ??
      (link.kind === "status" ? t("resources.source.status") : t("resources.source.sourceId")),
    code: t(`resources.source.kinds.${link.kind}`),
    example: exampleOf(link),
    type: link.type,
    generator: link.generator,
    args: link.args,
  }));
}

const KINDS: readonly LinkKind[] = ["id", "trait", "state", "status"];

/** A name for a new field not taken yet: "district", then "district2"… */
function freeName(fields: ResourceField[], name: string) {
  const taken = new Set(fields.map((field) => field.name));
  let candidate = name;
  for (let number = 2; taken.has(candidate); number++) candidate = `${name}${number}`;
  return candidate;
}

/** Adds a field taking something of the source that no field takes yet. */
function AddFromSource({
  emitter,
  options,
  fields,
  onAdd,
}: {
  emitter: StreamEmitter;
  options: LinkOption[];
  fields: ResourceField[];
  onAdd: (field: ResourceField) => void;
}) {
  const { t } = useTranslation();
  const links = linksOf(emitter);
  const added = (link: SourceLink) => fields.some((field) => isLinked(field, link));
  const left = links.filter((link) => !added(link));
  // The id field is named after the sources: "panel-" gives "panelId".
  const idName = `${emitter.idPrefix.replaceAll(/[^A-Za-z0-9]/g, "") || "source"}Id`;
  const nameOf = (link: SourceLink) => link.name ?? (link.kind === "status" ? "status" : idName);
  const exampleOf = (link: SourceLink) =>
    options.find((option) => option.generator === link.generator && option.args[0] === link.args[0])
      ?.example;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={left.length === 0}
        title={left.length === 0 ? t("streams.schema.allLinked") : undefined}
        className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:border-line-strong"
      >
        <TabSource className="size-4" aria-hidden />
        {t("streams.schema.addFromSource")}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        {KINDS.map((kind) => {
          const ofKind = links.filter((link) => link.kind === kind);
          if (ofKind.length === 0) return null;
          return (
            <div key={kind}>
              <DropdownMenuLabel>{t(`streams.schema.linkKinds.${kind}`)}</DropdownMenuLabel>
              {ofKind.map((link) => {
                const done = added(link);
                return (
                  <DropdownMenuItem
                    key={`${link.kind}:${link.name ?? ""}`}
                    disabled={done}
                    // The menu stays open, so several can be added in a row.
                    onSelect={(event) => {
                      event.preventDefault();
                      onAdd(fieldOfLink(link, freeName(fields, nameOf(link))));
                    }}
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
                      {nameOf(link)}
                    </span>
                    <span className="max-w-[40%] truncate text-xs text-fg-subtle">
                      {exampleOf(link)}
                    </span>
                    <IconCheck
                      className={cn("size-4 shrink-0 text-brand", !done && "invisible")}
                      aria-label={done ? t("streams.schema.inEvent") : undefined}
                    />
                  </DropdownMenuItem>
                );
              })}
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One event as the stream would send it now, made by the server from the fields on screen. */
function FieldsExample({
  projectId,
  fields,
  entityCount,
  emitter,
  typeField,
  eventName,
  notices,
  fieldStates,
}: {
  projectId: string;
  fields: ResourceField[];
  entityCount: number;
  emitter: StreamEmitter;
  typeField: string;
  eventName: string;
  notices: StreamSchema["notices"];
  fieldStates: StreamSchema["fieldStates"];
}) {
  const { t } = useTranslation();
  // 0 is the regular event; after it, each notice.
  const [picked, setPicked] = useState(0);
  const at = Math.min(picked, notices.length);
  const notice = at > 0 ? notices[at - 1] : undefined;
  const all = notice ? [...fields, ...notice.fields] : fields;
  const deferred = useDeferredValue(all);
  const deferredEmitter = useDeferredValue(emitter);
  const deferredStates = useDeferredValue(fieldStates);
  const valid = deferred.length > 0 && !hasFieldErrors(deferred);
  const preview = useStreamPreview(
    projectId,
    {
      fields: deferred,
      entityCount,
      emitter: deferredEmitter,
      fieldStates: deferredStates,
      seed: EXAMPLE_SEED,
    },
    valid,
  );
  const event = valid ? preview.data?.event : undefined;
  return (
    <Example
      event={
        event && notices.length > 0
          ? { [typeField || "type"]: notice ? notice.name : eventName, ...event }
          : event
      }
      onRefresh={valid ? () => void preview.refetch() : undefined}
      empty={t("streams.schema.fixFields")}
      picker={
        notices.length > 0 && (
          <Select
            size="sm"
            value={String(at)}
            onValueChange={(value) => setPicked(Number(value))}
            options={[
              { value: "0", label: eventName || t("streams.notices.regular") },
              ...notices.map((option, index) => ({
                value: String(index + 1),
                label: option.name || t("streams.notices.unnamed"),
              })),
            ]}
            aria-label={t("streams.notices.exampleOf")}
            className="w-full font-mono"
          />
        )
      }
    />
  );
}

/** The first record of a resource as the stream would send it in a mode. */
function ResourceExample({
  projectId,
  resource,
  mode,
}: {
  projectId: string;
  resource: ResourceSummary | undefined;
  mode: Mode;
}) {
  const { t } = useTranslation();
  const records = useRecords(
    projectId,
    resource?.id ?? "",
    { page: 0, size: 1, q: "" },
    resource !== undefined,
  );
  const record = records.data?.content[0];
  return (
    <Example
      event={record ? eventOfRecord(record, mode) : undefined}
      empty={t("streams.schema.noRecords")}
    />
  );
}

function Example({
  event,
  onRefresh,
  empty,
  picker,
}: {
  event: Record<string, unknown> | undefined;
  onRefresh?: () => void;
  empty: string;
  /** Which of the stream's event types the example is of. */
  picker?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{t("streams.schema.example")}</span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
          >
            <IconRefresh className="size-3.5" aria-hidden />
            {t("streams.schema.another")}
          </button>
        )}
      </div>
      {picker}
      <pre className="max-h-80 overflow-auto rounded-xl border border-line bg-canvas/60 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-fg-muted">
        {event ? JSON.stringify(event, null, 2) : empty}
      </pre>
    </div>
  );
}

/**
 * What a stream's events carry. Its own fields, edited as a resource's are, with signals that
 * move over time; or a resource's records, new, changed or picked at random. Switching between
 * the two keeps the stream's own fields, and the first switch to them copies the resource's.
 * On the side: the field the chart follows and an example event.
 */
export function SchemaTab({
  projectId,
  stream,
  schema,
  onChange,
  showErrors,
  onBlockingChange,
}: {
  projectId: string;
  /** The stream as saved: its id, and the example event of what it plays back. */
  stream: StreamDetail;
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
  onBlockingChange: (blocking: boolean) => void;
}) {
  const { t } = useTranslation();
  const fromReplay = schema.source === "REPLAY";
  // The first events of a file just read; otherwise the saved example, when it plays the same.
  const [replaySample, setReplaySample] = useState<Record<string, unknown>[] | null>(null);
  const [sampleIndex, setSampleIndex] = useState(0);
  const replayEvents =
    replaySample ??
    (schema.replay && (schema.replay.from === "RECORDING" || stream.replay?.id === schema.replay.id)
      ? [stream.sample]
      : []);
  const resourceQuery = useResources(projectId);
  const resources = resourceQuery.data ?? [];
  const noResources = resourceQuery.isSuccess && resources.length === 0;
  // The resource it reads now, or read last, with its fields.
  const linked = resources.find((candidate) => candidate.basePath === schema.resourcePath);
  const resource = resourceOf(schema, resources);
  const linkedFields = useResource(projectId, linked?.id).data?.fields;
  const fromResource = schema.source === "RESOURCE";
  const shownFields = fromResource ? (linkedFields ?? []) : schema.fields;
  const mode = schema.resourceMode ?? "NEW";
  const linkOptions = useLinkOptions(projectId, schema.emitter);
  // A field's "only in" follows it when it is renamed and goes when it is removed.
  const setFields = (fields: ResourceField[]) =>
    onChange(
      withValidChart(
        { ...schema, fields, fieldStates: followFields(schema.fieldStates, schema.fields, fields) },
        fields,
      ),
    );
  const onlyIn = useOnlyIn(schema, onChange);

  // The field its own chart followed, to restore when switching back from a resource.
  const [ownChart, setOwnChart] = useState(schema.source === "FIELDS" ? schema.chartField : null);

  const switchSource = (source: StreamSchema["source"]) => {
    if (source === schema.source) return;
    if (source === "REPLAY") {
      if (schema.source === "FIELDS") setOwnChart(schema.chartField);
      onChange({ ...schema, source, chartField: null });
      return;
    }
    if (source === "RESOURCE") {
      setOwnChart(schema.chartField);
      const next = linked ?? resources[0];
      // A chart follows a field of the stream's own; the resource's are picked again.
      onChange({
        ...schema,
        source,
        resourcePath: next?.basePath ?? null,
        resourceMode: mode,
        chartField: next === linked ? schema.chartField : null,
      });
      return;
    }
    const fields = schema.fields.length > 0 ? schema.fields : (linkedFields ?? []);
    onChange(withValidChart({ ...schema, source, fields, chartField: ownChart }, fields));
  };

  const chartOptions = [
    { value: COUNT, label: t("streams.schema.count") },
    ...(fromReplay
      ? Object.entries(replayEvents[0] ?? {})
          .filter(([, value]) => typeof value === "number")
          .map(([name]) => name)
      : numericNames(shownFields)
    ).map((name) => ({ value: name, label: name })),
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <SourceCards
          value={schema.source}
          onChange={switchSource}
          name="schema-source"
          sources={["FIELDS", "RESOURCE", "REPLAY"]}
        />

        {fromReplay ? (
          <ReplayEditor
            projectId={projectId}
            streamId={stream.id}
            replay={schema.replay}
            onChange={(replay) => onChange({ ...schema, replay, chartField: null })}
            onSample={(events) => {
              setReplaySample(events);
              setSampleIndex(0);
            }}
            showErrors={showErrors}
          />
        ) : fromResource && noResources ? (
          <EmptyState
            icon={NavResources}
            title={t("streams.create.noResources")}
            description={t("streams.schema.noResourcesDetail")}
            action={
              <Link
                to={`/app/projects/${projectId}/resources`}
                className={buttonClasses("secondary", "sm", "rounded-lg")}
              >
                {t("streams.schema.goToResources")}
                <IconArrowRight className="size-4" aria-hidden />
              </Link>
            }
            className="rounded-2xl border border-dashed border-line py-12"
          />
        ) : fromResource ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-end gap-5">
              <div className="min-w-64 flex-1">
                <Field label={t("streams.create.resource")}>
                  {(control) => (
                    <Select
                      {...control}
                      value={resource?.id ?? ""}
                      onValueChange={(id) => {
                        const next = resources.find((candidate) => candidate.id === id);
                        if (next) {
                          onChange({ ...schema, resourcePath: next.basePath, chartField: null });
                        }
                      }}
                      options={resources.map((candidate) => ({
                        value: candidate.id,
                        label: `${candidate.name}  ${candidate.basePath}`,
                      }))}
                      className="w-full"
                    />
                  )}
                </Field>
              </div>
              <div className="flex flex-col gap-2">
                <span aria-hidden className="text-sm font-medium">
                  {t("streams.create.mode")}
                </span>
                <div className="flex">
                  <SegmentedControl
                    legend={t("streams.create.mode")}
                    name="schema-mode"
                    value={mode}
                    onChange={(resourceMode) => onChange({ ...schema, resourceMode })}
                    options={MODES.map((option) => ({
                      value: option,
                      label: t(`streams.create.modes.${option}`),
                    }))}
                  />
                </div>
              </div>
            </div>
            {resource && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium">
                    {t("streams.schema.resourceFields", { name: resource.name })}
                  </span>
                  <Link
                    to={`/app/projects/${projectId}/resources/${resource.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-text hover:underline"
                  >
                    {t("streams.schema.editResource")}
                    <IconArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
                <ReadOnlyFields fields={linkedFields ?? []} siblings={resources} />
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {schema.notices.length > 0 && (
              <h2 className="text-sm font-medium">{t("streams.regular.regularFields")}</h2>
            )}
            <FieldsEditor
              fields={schema.fields}
              onChange={setFields}
              idField={null}
              siblings={resources}
              showErrors={showErrors}
              onBlockingChange={onBlockingChange}
              extraGenerators={STREAM_GENERATORS}
              links={linkOptions}
              rowExtras={onlyIn}
              actions={
                schema.emitter.enabled && (
                  <AddFromSource
                    emitter={schema.emitter}
                    options={linkOptions}
                    fields={schema.fields}
                    onAdd={(field) => setFields([...schema.fields, field])}
                  />
                )
              }
            />
            {showErrors && schema.fields.length === 0 && (
              <span className="text-sm text-danger">{t("streams.schema.noFields")}</span>
            )}
          </div>
        )}
        {schema.source === "FIELDS" && (
          <Notices
            schema={schema}
            onChange={onChange}
            showErrors={showErrors}
            resources={resources}
            links={linkOptions}
          />
        )}
      </div>

      {!(fromResource && noResources) && (
        <aside className="flex flex-col gap-5 rounded-2xl bg-surface p-5 shadow-card lg:sticky lg:top-36">
          <Field label={t("streams.schema.chart")}>
            {(control) => (
              <Select
                {...control}
                value={schema.chartField ?? COUNT}
                onValueChange={(value) =>
                  onChange({ ...schema, chartField: value === COUNT ? null : value })
                }
                options={chartOptions}
                className="w-full"
              />
            )}
          </Field>
          {schema.chartField && (
            <Field label={t("streams.schema.unit")}>
              {(control) => (
                <Input
                  {...control}
                  value={schema.unit ?? ""}
                  onChange={(event) => onChange({ ...schema, unit: event.target.value || null })}
                  maxLength={12}
                  placeholder="%"
                />
              )}
            </Field>
          )}
          {fromReplay ? (
            <Example
              event={replayEvents[sampleIndex % Math.max(replayEvents.length, 1)]}
              empty={t("streams.replay.noExample")}
              onRefresh={
                replayEvents.length > 1 ? () => setSampleIndex((index) => index + 1) : undefined
              }
            />
          ) : fromResource ? (
            <ResourceExample projectId={projectId} resource={resource} mode={mode} />
          ) : (
            <FieldsExample
              projectId={projectId}
              fields={schema.fields}
              entityCount={schema.entityCount}
              emitter={schema.emitter}
              typeField={schema.typeField.trim()}
              eventName={schema.eventName.trim()}
              notices={schema.notices}
              fieldStates={schema.fieldStates}
            />
          )}
        </aside>
      )}
    </div>
  );
}
