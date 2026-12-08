import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconDuplicate,
  IconGrip,
  IconMore,
  IconPlus,
  IconRules,
  IconTemplate,
  IconViewList,
} from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { HelpHint } from "@/components/ui/HelpHint";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import type { ResourceSummary } from "./api";
import { applySource, emptySource, hasRules, INPUT_CLASS, showsRules } from "./field-rules";
import { GeneratorPicker } from "./GeneratorPicker";
import { GENERATORS, ONE_OF, type Generator } from "./generators";
import { RulesPanel } from "./RulesPanel";
import {
  FIELD_TYPES,
  fieldError,
  MAX_DEPTH,
  newField,
  type FieldType,
  type ResourceField,
} from "./resource-fields";
import { fromTemplate, toTemplate, type TemplateIssue } from "./template";
import { TemplateEditor, type TemplateCompletion } from "./TemplateEditor";

const NO_GENERATORS: readonly Generator[] = [];

/** Types the id field may have. */
const ID_TYPES: readonly FieldType[] = ["UUID", "INTEGER"];

const ROW_GRID =
  "grid grid-cols-[1.25rem_minmax(0,1fr)_2.25rem_2.25rem] items-center gap-x-3 gap-y-2 md:grid-cols-[1.25rem_minmax(0,1.1fr)_8.5rem_minmax(0,1.6fr)_3rem_2.25rem_2.25rem]";

type View = "visual" | "template";

/** A name not taken in the list: "email", then "emailCopy", "emailCopy2"… */
function freeName(fields: ResourceField[], name: string) {
  const taken = new Set(fields.map((field) => field.name));
  let candidate = `${name}Copy`;
  for (let number = 2; taken.has(candidate); number++) candidate = `${name}Copy${number}`;
  return candidate;
}

/** The fields a field holds, and the same field with other ones. */
const nested = (field: ResourceField) =>
  field.type === "OBJECT"
    ? {
        fields: field.fields ?? [],
        with: (fields: ResourceField[]) => ({ ...field, fields }),
      }
    : field.type === "ARRAY" && field.generator === null && field.items?.type === "OBJECT"
      ? {
          fields: field.items.fields ?? [],
          with: (fields: ResourceField[]) => ({
            ...field,
            items: { ...(field.items ?? newField()), fields },
          }),
        }
      : null;

interface ListContext {
  siblings: ResourceSummary[];
  extraGenerators: readonly Generator[];
  showErrors: boolean;
  /** Path of the name input to focus once it renders, such as "3" or "3.0". */
  focus: string | null;
  setFocus: (path: string | null) => void;
}

/**
 * The space between two rows. On hover it opens into a dashed zone that inserts a field there;
 * while a row is dragged every gap opens, and dropping the row on one moves it there.
 */
function InsertGap({
  onInsert,
  dragging,
  onDropRow,
}: {
  onInsert: () => void;
  /** Whether a row is being dragged. */
  dragging: boolean;
  onDropRow: () => void;
}) {
  const { t } = useTranslation();
  const [over, setOver] = useState(false);
  return (
    // A drop target while dragging; the button inside is the interaction otherwise.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      onDragOver={(event) => {
        if (!dragging) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        // Moving onto the zone's own text is not leaving it.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onDropRow();
      }}
      className={cn(
        "group/gap relative transition-[height] duration-200 ease-out",
        dragging ? "h-12" : "h-2 hover:h-12 has-focus-visible:h-12 motion-reduce:transition-none",
      )}
    >
      <button
        type="button"
        onClick={onInsert}
        tabIndex={dragging ? -1 : 0}
        className={cn(
          "absolute inset-x-0 inset-y-1.5 flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed text-sm font-medium outline-none",
          "transition-[opacity,background-color,border-color,color] duration-200",
          dragging
            ? over
              ? "border-brand bg-brand-soft/60 text-brand-text opacity-100"
              : "border-line-strong bg-subtle/40 text-fg-subtle opacity-100"
            : "border-brand/40 bg-brand-soft/25 text-brand-text opacity-0 group-hover/gap:opacity-100 hover:border-brand/70 hover:bg-brand-soft/45 focus-visible:border-brand focus-visible:opacity-100",
        )}
      >
        <span
          className={cn(
            "grid size-6 place-items-center rounded-full transition-transform duration-300",
            dragging && !over ? "bg-line text-fg-muted" : "bg-brand text-brand-fg",
            !dragging && "group-hover/gap:rotate-90",
          )}
        >
          <IconPlus className="size-3.5" aria-hidden />
        </span>
        {dragging ? t("resources.field.dropHere") : t("resources.field.insert")}
      </button>
    </li>
  );
}

function FieldRow({
  field,
  path,
  isId,
  error,
  context,
  depth,
  onChange,
  onRemove,
  onDuplicate,
  onAddAfter,
  drag,
}: {
  field: ResourceField;
  path: string;
  isId: boolean;
  error: ReturnType<typeof fieldError>;
  context: ListContext;
  /** Level of the row: 1 for the record's own fields. */
  depth: number;
  onChange: (field: ResourceField) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onAddAfter: () => void;
  drag: { onDragStart: () => void; onDragEnd: () => void };
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rules = !isId && showsRules(field);
  // At the last level a field cannot hold fields of its own.
  const types = isId
    ? ID_TYPES
    : FIELD_TYPES.filter((type) => depth < MAX_DEPTH || type !== "OBJECT");
  const typeOptions = types.map((type) => ({
    value: type,
    label: t(`resources.types.${type}`),
  }));
  const shownName = field.name || t("resources.field.unnamed");

  const changeType = (type: FieldType) => {
    // A relation survives a change between id types; anything else starts over.
    const keepsRelation = field.references !== null && type !== "OBJECT" && type !== "ARRAY";
    const keepsOneOf = field.generator === ONE_OF && (type === "STRING" || type === "INTEGER");
    onChange(
      applySource(field, {
        ...emptySource(type),
        ...(keepsRelation && { references: field.references }),
        ...(keepsOneOf && { generator: ONE_OF }),
      }),
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <div
        className={cn(
          ROW_GRID,
          "rounded-xl bg-surface px-3 py-2 shadow-card transition-shadow",
          open && rules && "ring-1 ring-brand/30",
        )}
      >
        <span
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            drag.onDragStart();
          }}
          onDragEnd={drag.onDragEnd}
          aria-label={t("resources.field.drag")}
          className="grid h-9 cursor-grab place-items-center text-fg-subtle active:cursor-grabbing"
        >
          <IconGrip className="size-4" aria-hidden />
        </span>

        <input
          ref={
            context.focus === path
              ? (element) => {
                  element?.focus();
                }
              : undefined
          }
          onFocus={() => {
            if (context.focus === path) context.setFocus(null);
          }}
          value={field.name}
          onChange={(event) => onChange({ ...field, name: event.target.value })}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onAddAfter();
            }
          }}
          readOnly={isId}
          spellCheck={false}
          autoComplete="off"
          aria-label={t("resources.field.name")}
          aria-invalid={error !== null}
          placeholder={t("resources.field.namePlaceholder")}
          className={cn(
            INPUT_CLASS,
            "font-mono",
            isId && "bg-canvas text-fg-muted hover:border-line",
          )}
        />

        <span className="col-span-3 col-start-2 md:col-span-1 md:col-start-auto">
          <Select
            value={field.type}
            onValueChange={changeType}
            options={typeOptions}
            aria-label={t("resources.field.type")}
            size="sm"
            className="w-full"
          />
        </span>

        <span className="col-span-3 col-start-2 min-w-0 md:col-span-1 md:col-start-auto">
          <GeneratorPicker
            field={field}
            siblings={context.siblings}
            disabled={isId}
            label={t("resources.field.values")}
            extra={context.extraGenerators}
            onPick={(patch, needsRules) => {
              onChange(applySource(field, patch));
              if (needsRules) setOpen(true);
            }}
          />
        </span>

        <label className="col-span-3 col-start-2 flex items-center gap-2 text-sm text-fg-muted md:col-span-1 md:col-start-auto md:justify-center">
          <Switch
            checked={field.required}
            onCheckedChange={(required) => onChange({ ...field, required })}
            disabled={isId}
            aria-label={t("resources.field.required")}
          />
          <span className="md:sr-only">{t("resources.field.required")}</span>
        </label>

        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-label={t("resources.field.rules", { name: shownName })}
          title={t("resources.field.rules", { name: shownName })}
          className={cn(
            "relative col-start-3 row-start-1 grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg md:col-start-auto md:row-start-auto",
            open && "bg-subtle text-fg",
            !rules && "invisible",
          )}
        >
          <IconRules className="size-4" aria-hidden />
          {hasRules(field) && !open && (
            <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-brand" />
          )}
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isId}
            aria-label={t("resources.field.more", { name: shownName })}
            className="col-start-4 row-start-1 grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg disabled:invisible data-[state=open]:bg-subtle md:col-start-auto md:row-start-auto"
          >
            <IconMore className="size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem
              icon={<IconDuplicate className="size-4" aria-hidden />}
              onSelect={onDuplicate}
            >
              {t("resources.field.duplicate")}
            </DropdownMenuItem>
            <DropdownMenuItem
              tone="danger"
              icon={<IconDelete className="size-4" aria-hidden />}
              onSelect={onRemove}
            >
              {t("resources.field.remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {error && (
        <span className="px-3 text-xs text-danger">{t(`resources.field.errors.${error}`)}</span>
      )}
      {open && rules && (
        <RulesPanel
          field={field}
          onChange={onChange}
          siblings={context.siblings}
          canNest={depth < MAX_DEPTH}
        />
      )}
    </div>
  );
}

/** One level of fields: rows that reorder by dragging, with a way in between to insert one. */
function FieldList({
  fields,
  onChange,
  prefix,
  idField,
  context,
  depth,
}: {
  fields: ResourceField[];
  onChange: (fields: ResourceField[]) => void;
  /** Level of these fields: 1 for the record's own. */
  depth: number;
  /** Path of this level, such as "" for the root or "3." for the fields of the fourth one. */
  prefix: string;
  /** The id field's name, at the root only. */
  idField: string | null;
  context: ListContext;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const insertAt = (index: number, field = newField()) => {
    onChange(fields.toSpliced(index, 0, field));
    context.setFocus(`${prefix}${index}`);
  };
  const move = (from: number, to: number) => {
    const next = [...fields];
    const [moved] = next.splice(from, 1);
    if (moved) next.splice(to, 0, moved);
    onChange(next);
  };

  return (
    <ul className="flex flex-col">
      {fields.flatMap((field, index) => {
        const isId = idField !== null && field.name === idField && fields.indexOf(field) === index;
        const error = context.showErrors ? fieldError(fields, index) : null;
        const children = nested(field);
        const path = `${prefix}${index}`;
        const row = (
          // A drop target only; the drag handle and the controls inside are the interaction.
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
          <li
            key={path}
            onDragOver={(event) => {
              if (dragging === null) return;
              event.preventDefault();
              setOver(index);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragging !== null && dragging !== index) move(dragging, index);
              setDragging(null);
              setOver(null);
            }}
            className={cn(
              "flex flex-col gap-2 rounded-xl transition-opacity",
              dragging === index && "opacity-50",
              over === index && dragging !== null && dragging !== index && "ring-2 ring-brand/40",
            )}
          >
            <FieldRow
              field={field}
              path={path}
              isId={isId}
              error={error}
              context={context}
              depth={depth}
              onChange={(changed) => onChange(fields.with(index, changed))}
              onRemove={() => onChange(fields.toSpliced(index, 1))}
              onDuplicate={() =>
                insertAt(index + 1, { ...field, name: freeName(fields, field.name) })
              }
              onAddAfter={() => insertAt(index + 1)}
              drag={{
                onDragStart: () => setDragging(index),
                onDragEnd: () => {
                  setDragging(null);
                  setOver(null);
                },
              }}
            />
            {children && (
              <div className="ml-3 flex flex-col gap-2 border-l border-line pl-4">
                <FieldList
                  fields={children.fields}
                  onChange={(next) => onChange(fields.with(index, children.with(next)))}
                  prefix={`${path}.`}
                  idField={null}
                  context={context}
                  depth={depth + 1}
                />
                <button
                  type="button"
                  onClick={() => {
                    onChange(fields.with(index, children.with([...children.fields, newField()])));
                    context.setFocus(`${path}.${children.fields.length}`);
                  }}
                  className="inline-flex h-8 w-fit items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                >
                  <IconPlus className="size-3.5" aria-hidden />
                  {t("resources.field.addChild")}
                </button>
              </div>
            )}
          </li>
        );
        return index === 0
          ? [row]
          : [
              <InsertGap
                key={`gap-${path}`}
                onInsert={() => insertAt(index)}
                dragging={dragging !== null}
                onDropRow={() => {
                  // The gap sits before this row; a row moving down lands one place earlier.
                  if (dragging !== null) move(dragging, dragging < index ? index - 1 : index);
                  setDragging(null);
                  setOver(null);
                }}
              />,
              row,
            ];
      })}
    </ul>
  );
}

/**
 * The fields of a resource, in two views of the same thing. Visual: one row each with its name,
 * type, how its values are made and whether it is required, and a panel with the details.
 * Template: the record written as an object template, for those who prefer to type it.
 */
export function FieldsEditor({
  fields,
  onChange,
  idField,
  siblings,
  showErrors,
  onBlockingChange,
  extraGenerators = NO_GENERATORS,
}: {
  fields: ResourceField[];
  onChange: (fields: ResourceField[]) => void;
  /** The field that identifies a record; null when there is none, as in a stream's events. */
  idField: string | null;
  /** The project's other resources, for relations. */
  siblings: ResourceSummary[];
  showErrors: boolean;
  /** Told whether the template has errors, so saving waits for them to be fixed. */
  onBlockingChange?: (blocking: boolean) => void;
  /** Generators offered besides the catalog, such as a stream's signals. */
  extraGenerators?: readonly Generator[];
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("visual");
  const [focus, setFocus] = useState<string | null>(null);
  // The template text and the fields it was written from or produced.
  const [template, setTemplate] = useState({ text: "", source: fields });

  // Fields changed from outside (discard, a save) rewrite the template.
  if (view === "template" && template.source !== fields) {
    setTemplate({ text: toTemplate(fields), source: fields });
  }

  const check = (text: string) => {
    const parsed = fromTemplate(text, { idField, previous: fields });
    return parsed.ok ? [] : parsed.issues;
  };
  const issues = view === "template" ? check(template.text) : [];
  const blocking = issues.length > 0;
  useEffect(() => onBlockingChange?.(blocking), [blocking, onBlockingChange]);

  const describe = (issue: TemplateIssue) =>
    t(`resources.template.errors.${issue.code}`, {
      path: issue.path.join(".") || "-",
      detail: issue.detail ?? "",
    });

  const completions = useMemo<TemplateCompletion[]>(
    () => [
      ...["uuid", "integer", "string", "number", "boolean", "date"].map((call) => ({
        call,
        detail: t("resources.template.plain"),
      })),
      { call: "oneOf(a, b)", detail: t("resources.source.oneOf") },
      ...siblings.map((sibling) => ({
        call: `ref(${sibling.basePath})`,
        detail: t("resources.source.relation", { name: sibling.name }),
      })),
      ...[...extraGenerators, ...GENERATORS].map((generator) => ({
        call: generator.key,
        detail: `${t(`resources.generators.${generator.key}`)}  ${generator.example}`,
      })),
    ],
    [extraGenerators, siblings, t],
  );

  const switchTo = (next: View) => {
    if (next === view || (next === "visual" && blocking)) return;
    if (next === "template") setTemplate({ text: toTemplate(fields), source: fields });
    setView(next);
  };

  const context: ListContext = { siblings, extraGenerators, showErrors, focus, setFocus };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SegmentedControl
            legend={t("resources.views.label")}
            name="fields-view"
            value={view}
            onChange={switchTo}
            options={[
              {
                value: "visual",
                label: t("resources.views.visual"),
                icon: IconViewList,
                disabled: blocking,
                title: blocking ? t("resources.template.fixFirst") : undefined,
              },
              { value: "template", label: t("resources.views.template"), icon: IconTemplate },
            ]}
          />
          {view === "template" && (
            <HelpHint label={t("resources.template.helpLabel")}>
              <span className="flex flex-col gap-2">
                <span>{t("resources.template.help")}</span>
                <code className="rounded-lg bg-subtle px-2 py-1.5 font-mono text-xs whitespace-pre text-fg">
                  {`"price": "$commerce.price(5, 60)"\n"status": "$oneOf(draft, done)"\n"owner": "$ref(/trainers)"\n"nickname?": "$internet.username"\n"tags": ["$word.noun", 1, 3]\n"currency": "MXN"`}
                </code>
              </span>
            </HelpHint>
          )}
        </div>

        {view === "visual" ? (
          <button
            type="button"
            onClick={() => {
              onChange([...fields, newField()]);
              setFocus(String(fields.length));
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong"
          >
            <IconPlus className="size-4" aria-hidden />
            {t("resources.field.add")}
          </button>
        ) : (
          blocking && (
            <span className="text-sm text-danger">
              {t("resources.template.issues", { count: issues.length })}
            </span>
          )
        )}
      </div>

      {view === "visual" ? (
        <div className="flex flex-col gap-2">
          <div className={cn(ROW_GRID, "hidden px-3 text-xs font-medium text-fg-subtle md:grid")}>
            <span />
            <span>{t("resources.field.name")}</span>
            <span>{t("resources.field.type")}</span>
            <span>{t("resources.field.values")}</span>
            <span className="text-center">{t("resources.field.requiredShort")}</span>
            <span />
            <span />
          </div>
          <FieldList
            fields={fields}
            onChange={onChange}
            prefix=""
            idField={idField}
            context={context}
            depth={1}
          />
        </div>
      ) : (
        <TemplateEditor
          value={template.text}
          onChange={(text) => {
            const parsed = fromTemplate(text, { idField, previous: fields });
            if (parsed.ok) {
              setTemplate({ text, source: parsed.fields });
              onChange(parsed.fields);
            } else {
              setTemplate({ text, source: fields });
            }
          }}
          check={check}
          message={describe}
          completions={completions}
          snippets={[
            "uuid",
            "person.fullName",
            "internet.email",
            "number.int(1, 100)",
            "commerce.price(1, 500)",
            "date.recent(30)",
            "datatype.boolean",
            "oneOf(a, b)",
            ...siblings.map((sibling) => `ref(${sibling.basePath})`),
          ]}
          label={t("resources.template.label")}
        />
      )}
    </div>
  );
}
