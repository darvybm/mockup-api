import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight, IconRefresh } from "@/components/icons";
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
import { SourceLabel } from "@/features/resources/GeneratorPicker";
import { STREAM_GENERATORS } from "@/features/resources/generators";
import { hasFieldErrors, type ResourceField } from "@/features/resources/resource-fields";
import type { Schemas } from "@/lib/api/client";

import { useStreamPreview, type StreamDetail, type StreamSchema } from "./api";
import { SourceCards } from "./SourceCards";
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

/** One event as the stream would send it now, made by the server from the fields on screen. */
function FieldsExample({
  projectId,
  fields,
  entityCount,
}: {
  projectId: string;
  fields: ResourceField[];
  entityCount: number;
}) {
  const { t } = useTranslation();
  const deferred = useDeferredValue(fields);
  const valid = deferred.length > 0 && !hasFieldErrors(deferred);
  const preview = useStreamPreview(projectId, { fields: deferred, entityCount }, valid);
  return (
    <Example
      event={valid ? preview.data?.event : undefined}
      onRefresh={valid ? () => void preview.refetch() : undefined}
      empty={t("streams.schema.fixFields")}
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
}: {
  event: Record<string, unknown> | undefined;
  onRefresh?: () => void;
  empty: string;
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
  stream: StreamDetail;
  schema: StreamSchema;
  onChange: (schema: StreamSchema) => void;
  showErrors: boolean;
  onBlockingChange: (blocking: boolean) => void;
}) {
  const { t } = useTranslation();
  const resources = useResources(projectId).data ?? [];
  // The resource it reads now, or read last, with its fields.
  const linked = resources.find((candidate) => candidate.basePath === schema.resourcePath);
  const resource = resourceOf(schema, resources);
  const linkedFields = useResource(projectId, linked?.id).data?.fields;
  const fromResource = schema.source === "RESOURCE";
  const shownFields = fromResource ? (linkedFields ?? []) : schema.fields;
  const mode = schema.resourceMode ?? "NEW";

  // The field its own chart followed, to restore when switching back from a resource.
  const [ownChart, setOwnChart] = useState(schema.source === "FIELDS" ? schema.chartField : null);

  const switchSource = (source: StreamSchema["source"]) => {
    if (source === schema.source) return;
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
    ...numericNames(shownFields).map((name) => ({ value: name, label: name })),
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex flex-col gap-6">
        <SourceCards value={schema.source} onChange={switchSource} name="schema-source" />

        {fromResource ? (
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
            <FieldsEditor
              fields={schema.fields}
              onChange={(fields) => onChange(withValidChart({ ...schema, fields }, fields))}
              idField={null}
              siblings={resources}
              showErrors={showErrors}
              onBlockingChange={onBlockingChange}
              extraGenerators={STREAM_GENERATORS}
            />
            {showErrors && schema.fields.length === 0 && (
              <span className="text-sm text-danger">{t("streams.schema.noFields")}</span>
            )}
          </div>
        )}
      </div>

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
        {fromResource ? (
          <ResourceExample projectId={projectId} resource={resource} mode={mode} />
        ) : (
          <FieldsExample
            projectId={projectId}
            fields={schema.fields}
            entityCount={stream.entityCount}
          />
        )}
      </aside>
    </div>
  );
}
