import { Dialog as DialogPrimitive, Popover } from "radix-ui";
import { useDeferredValue, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconChevronDown, IconClose, IconDelete } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import {
  useRecord,
  useRecords,
  useUpdateRecord,
  type ResourceRecord,
  type ResourceSummary,
} from "./api";
import { INPUT_CLASS } from "./field-rules";
import { ONE_OF } from "./generators";
import type { ResourceField } from "./resource-fields";

type Problem = "required" | "integer" | "number" | "date" | "list";
type Errors = Record<string, Problem>;

/** Select value for "no value": an empty one is not allowed in a select. */
const NONE = "__none__";

const isEmpty = (value: unknown) => value === null || value === undefined || value === "";

/** What is wrong with a value for a field, if anything, as a translation key. */
function problemOf(field: ResourceField, value: unknown): Problem | null {
  if (isEmpty(value)) return field.required ? "required" : null;
  switch (field.type) {
    case "INTEGER":
      return Number.isInteger(value) ? null : "integer";
    case "NUMBER":
      return typeof value === "number" && Number.isFinite(value) ? null : "number";
    case "DATE":
      return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? null : "date";
    case "ARRAY":
      return Array.isArray(value) ? null : "list";
    default:
      return null;
  }
}

/** Every problem of a record's values, by the path of the field ("place.city"). */
function validate(fields: ResourceField[], record: ResourceRecord, prefix = ""): Errors {
  return Object.assign(
    {},
    ...fields.map((field) => {
      const value = record[field.name];
      const path = `${prefix}${field.name}`;
      if (field.type === "OBJECT" && value && typeof value === "object" && !field.generator) {
        return validate(field.fields ?? [], value as ResourceRecord, `${path}.`);
      }
      const problem = problemOf(field, value);
      return problem ? { [path]: problem } : {};
    }),
  );
}

/** A labelled value: the field's name and type above its control, and its problem below. */
function Labelled({
  field,
  error,
  children,
}: {
  field: ResourceField;
  error?: string;
  children: (id: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-mono text-fg">
          {field.name}
          {field.required && <span className="text-danger"> *</span>}
        </span>
        <span className="text-xs text-fg-subtle">
          {field.references ?? t(`resources.types.${field.type}`)}
        </span>
      </label>
      {children(id)}
      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}

/** A value written as JSON, for lists and anything without a control of its own. */
function JsonInput({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
  invalid: boolean;
}) {
  const [text, setText] = useState(() => JSON.stringify(value ?? null));
  const [broken, setBroken] = useState(false);
  return (
    <textarea
      id={id}
      value={text}
      rows={Math.min(6, Math.max(2, Math.ceil(text.length / 48)))}
      onChange={(event) => {
        setText(event.target.value);
        try {
          onChange(JSON.parse(event.target.value));
          setBroken(false);
        } catch {
          setBroken(true);
        }
      }}
      spellCheck={false}
      aria-invalid={invalid || broken}
      className={cn(INPUT_CLASS, "h-auto resize-y py-2 font-mono text-[13px]")}
    />
  );
}

/** How many records the relation picker shows at a time: the search narrows the rest. */
const REFERENCE_PAGE = 20;

/** A record's id and the first text that names it, for relation options. */
function describe(record: ResourceRecord) {
  const key = record.id ?? Object.values(record)[0];
  const name = Object.entries(record).find(
    ([field, candidate]) => field !== "id" && typeof candidate === "string",
  )?.[1];
  return { key, name: typeof name === "string" ? name : null };
}

/**
 * A value picked from the records of the resource a field points to. The records are searched on the
 * server a page at a time, so a target with thousands of them stays fast.
 */
function ReferenceInput({
  id,
  projectId,
  target,
  value,
  required,
  onChange,
}: {
  id: string;
  projectId: string;
  target: ResourceSummary | undefined;
  value: unknown;
  required: boolean;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query.trim());
  const targetId = target?.id ?? "";
  const current = isEmpty(value) ? null : String(value);
  const selected = useRecord(
    projectId,
    targetId,
    current ?? "",
    target !== undefined && current !== null,
  );
  const results = useRecords(
    projectId,
    targetId,
    { page: 0, size: REFERENCE_PAGE, q: search },
    target !== undefined && open,
  );

  if (!target) {
    return (
      <input
        id={id}
        value={current ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        className={cn(INPUT_CLASS, "font-mono")}
      />
    );
  }

  const records = results.data?.content ?? [];
  const total = results.data?.totalElements ?? 0;
  const options = [
    ...(required ? [] : [{ key: null as unknown, name: t("resources.data.none"), none: true }]),
    ...records.map((record) => ({ ...describe(record), none: false })),
  ];

  const pick = (key: unknown) => {
    onChange(key);
    setOpen(false);
    setQuery("");
  };

  // Arrows move through the options; Enter in the search picks the first record.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
      const first = records[0];
      if (first) {
        event.preventDefault();
        pick(describe(first).key);
      }
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-option]")];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? Math.min(at + 1, buttons.length - 1) : at - 1;
    event.preventDefault();
    if (next < 0) event.currentTarget.querySelector("input")?.focus();
    else buttons[next]?.focus();
  };

  const name = selected.data ? describe(selected.data).name : null;
  const missing = current !== null && selected.isSuccess && selected.data === null;

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <Popover.Trigger
        id={id}
        aria-label={t("resources.data.reference.pick", { target: target.name })}
        className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-left text-sm transition-colors hover:border-line-strong focus-visible:border-brand focus-visible:outline-none data-[state=open]:border-brand"
      >
        {current === null ? (
          <span className="flex-1 truncate text-fg-subtle">{t("resources.data.none")}</span>
        ) : (
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="shrink-0 font-mono text-fg">{current}</span>
            {name && <span className="truncate text-fg-muted">{name}</span>}
            {missing && (
              <span className="truncate text-xs text-danger">
                {t("resources.data.reference.missing")}
              </span>
            )}
          </span>
        )}
        <IconChevronDown className="size-4 shrink-0 text-fg-subtle" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onKeyDown={onKeyDown}
          className="z-50 flex max-h-(--radix-popover-content-available-height) w-(--radix-popover-trigger-width) min-w-72 flex-col gap-2 rounded-xl border border-line bg-surface p-2 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <SearchInput
            value={query}
            onChange={setQuery}
            label={t("resources.data.reference.search")}
            size="sm"
          />
          <div className="scrollbar-none flex max-h-72 flex-col overflow-y-auto">
            {options.map((option) => {
              const isSelected = option.none ? current === null : String(option.key) === current;
              return (
                <button
                  key={option.none ? "none" : String(option.key)}
                  type="button"
                  data-option
                  onClick={() => pick(option.key)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors outline-none hover:bg-subtle focus-visible:bg-subtle",
                    isSelected && "bg-subtle",
                  )}
                >
                  {option.none ? (
                    <span className="flex-1 truncate text-fg-muted">{option.name}</span>
                  ) : (
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <span className="shrink-0 font-mono text-fg">{String(option.key)}</span>
                      {option.name && <span className="truncate text-fg-muted">{option.name}</span>}
                    </span>
                  )}
                  <IconCheck
                    className={cn("size-4 shrink-0 text-brand", !isSelected && "invisible")}
                    aria-hidden
                  />
                </button>
              );
            })}
            {results.isSuccess && records.length === 0 && (
              <p className="px-2 py-6 text-center text-sm text-fg-muted">
                {t("resources.data.reference.noResults")}
              </p>
            )}
          </div>
          {total > records.length && (
            <p className="border-t border-line px-2 pt-2 text-xs text-fg-subtle">
              {t("resources.data.reference.shown", { shown: records.length, total })}
            </p>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One control per field, by its type; objects nest their own fields. */
function FieldControls({
  fields,
  record,
  onChange,
  errors,
  prefix,
  projectId,
  siblings,
}: {
  fields: ResourceField[];
  record: ResourceRecord;
  onChange: (record: ResourceRecord) => void;
  errors: Errors;
  prefix: string;
  projectId: string;
  siblings: ResourceSummary[];
}) {
  const { t } = useTranslation();
  const set = (name: string, value: unknown) => onChange({ ...record, [name]: value });

  return fields.map((field) => {
    const value = record[field.name];
    const path = `${prefix}${field.name}`;
    const problem = errors[path];
    const error = problem ? t(`resources.data.errors.${problem}`) : undefined;

    if (field.type === "OBJECT" && !field.generator) {
      const inner = value && typeof value === "object" ? (value as ResourceRecord) : {};
      return (
        <fieldset key={path} className="flex flex-col gap-3">
          <legend className="mb-2 font-mono text-sm text-fg">{field.name}</legend>
          <div className="flex flex-col gap-4 border-l border-line pl-4">
            <FieldControls
              fields={field.fields ?? []}
              record={inner}
              onChange={(next) => set(field.name, next)}
              errors={errors}
              prefix={`${path}.`}
              projectId={projectId}
              siblings={siblings}
            />
          </div>
        </fieldset>
      );
    }

    return (
      <Labelled key={path} field={field} error={error}>
        {(id) => {
          if (field.references) {
            return (
              <ReferenceInput
                id={id}
                projectId={projectId}
                target={siblings.find((sibling) => sibling.basePath === field.references)}
                value={value}
                required={field.required}
                onChange={(next) => set(field.name, next)}
              />
            );
          }
          if (field.generator === ONE_OF && field.args.length > 0) {
            const current = isEmpty(value) ? NONE : String(value);
            const options = field.args.map((option) => ({
              value: String(option),
              label: String(option),
            }));
            return (
              <Select
                id={id}
                value={current}
                onValueChange={(next) =>
                  set(
                    field.name,
                    next === NONE ? null : field.type === "STRING" ? next : Number(next),
                  )
                }
                options={[
                  ...(field.required && current !== NONE
                    ? []
                    : [{ value: NONE, label: t("resources.data.none") }]),
                  ...(options.some((option) => option.value === current) || current === NONE
                    ? []
                    : [{ value: current, label: current }]),
                  ...options,
                ]}
                size="sm"
              />
            );
          }
          switch (field.type) {
            case "BOOLEAN":
              return (
                <span className="flex h-9 items-center">
                  <Switch
                    id={id}
                    checked={value === true}
                    onCheckedChange={(next) => set(field.name, next)}
                  />
                </span>
              );
            case "INTEGER":
            case "NUMBER":
              return (
                <input
                  id={id}
                  type="number"
                  step={field.type === "INTEGER" ? 1 : "any"}
                  value={typeof value === "number" ? value : ""}
                  onChange={(event) =>
                    set(field.name, event.target.value === "" ? null : Number(event.target.value))
                  }
                  aria-invalid={error !== undefined}
                  className={cn(INPUT_CLASS, "font-mono tabular-nums")}
                />
              );
            case "STRING":
            case "DATE":
            case "UUID":
              return typeof value === "string" || isEmpty(value) ? (
                <input
                  id={id}
                  value={typeof value === "string" ? value : ""}
                  onChange={(event) =>
                    set(
                      field.name,
                      event.target.value === "" && !field.required ? null : event.target.value,
                    )
                  }
                  spellCheck={field.type === "STRING"}
                  aria-invalid={error !== undefined}
                  className={cn(INPUT_CLASS, field.type !== "STRING" && "font-mono")}
                />
              ) : (
                <JsonInput
                  id={id}
                  value={value}
                  onChange={(next) => set(field.name, next)}
                  invalid={error !== undefined}
                />
              );
            default:
              return (
                <JsonInput
                  id={id}
                  value={value}
                  onChange={(next) => set(field.name, next)}
                  invalid={error !== undefined}
                />
              );
          }
        }}
      </Labelled>
    );
  });
}

/** The form of one record, once open. */
function RecordForm({
  projectId,
  resourceId,
  idField,
  fields,
  siblings,
  record,
  onDone,
  onDelete,
}: {
  projectId: string;
  resourceId: string;
  idField: string;
  fields: ResourceField[];
  siblings: ResourceSummary[];
  record: ResourceRecord;
  onDone: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const update = useUpdateRecord(projectId, resourceId);
  const [draft, setDraft] = useState(record);
  const [errors, setErrors] = useState<Errors>({});
  const recordId = String(record[idField]);
  const editable = fields.filter((field) => field.name !== idField);
  const dirty = JSON.stringify(draft) !== JSON.stringify(record);

  const save = () => {
    const found = validate(editable, draft);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    update.mutate({ recordId, record: draft }, { onSuccess: onDone });
  };

  return (
    <>
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-mono text-fg-muted">{idField}</span>
          <span className="truncate font-mono text-fg">{recordId}</span>
        </div>
        {update.error && (
          <Alert tone="danger">
            {update.error instanceof ApiError
              ? (update.error.detail ?? t("errors.unexpected"))
              : t("errors.unexpected")}
          </Alert>
        )}
        <FieldControls
          fields={editable}
          record={draft}
          onChange={setDraft}
          errors={errors}
          prefix=""
          projectId={projectId}
          siblings={siblings}
        />
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-line px-5 py-3">
        <Button variant="ghost" onClick={onDelete} className="gap-2 text-danger hover:text-danger">
          <IconDelete className="size-4" aria-hidden />
          {t("resources.data.deleteOne")}
        </Button>
        <span className="flex gap-2">
          <Button variant="secondary" onClick={onDone}>
            {t("common.cancel")}
          </Button>
          <Button onClick={save} disabled={!dirty || update.isPending}>
            {update.isPending ? t("editor.saving") : t("editor.save")}
          </Button>
        </span>
      </div>
    </>
  );
}

/** A record in a panel on the right, with a control per field to edit it. */
export function RecordPanel({
  record,
  onClose,
  onDelete,
  ...form
}: {
  projectId: string;
  resourceId: string;
  idField: string;
  fields: ResourceField[];
  siblings: ResourceSummary[];
  record: ResourceRecord | null;
  onClose: () => void;
  onDelete: (record: ResourceRecord) => void;
}) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Root
      open={record !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay/60 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[520px] flex-col border-l border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-slide-in-right">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <DialogPrimitive.Title className="text-base font-semibold">
              {t("resources.data.record")}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {t("resources.data.record")}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label={t("common.close")}
              className="grid size-8 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconClose className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          {record && (
            <RecordForm
              key={String(record[form.idField])}
              {...form}
              record={record}
              onDone={onClose}
              onDelete={() => onDelete(record)}
            />
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
