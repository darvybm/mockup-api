import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";
import { textOf } from "@/lib/values";

import type { ResourceSummary } from "./api";
import { applySource, INPUT_CLASS, UNIQUE_TYPES } from "./field-rules";
import { GeneratorPicker } from "./GeneratorPicker";
import { FIXED, GENERATOR_BY_KEY, ONE_OF, type GeneratorParam } from "./generators";
import { FIELD_TYPES, newField, type ResourceField } from "./resource-fields";
import { formatArgs, parseArgs, type Arg } from "./template";

/** A labelled control in the panel's grid. */
function Rule({
  label,
  children,
  wide,
}: {
  label: string;
  children: (id: string) => ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", wide && "col-span-full")}>
      <label htmlFor={id} className="text-xs text-fg-muted">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

/** One input per argument of a generator; empty keeps the default, shown as placeholder. */
function ParamInputs({
  params,
  args,
  onChange,
}: {
  params: readonly GeneratorParam[];
  args: readonly Arg[];
  onChange: (args: Arg[]) => void;
}) {
  const { t } = useTranslation();
  const set = (index: number, raw: string, kind: GeneratorParam["kind"]) => {
    const next: Arg[] = params.map((_, at) => args[at] ?? null);
    next[index] = raw.trim() === "" ? null : kind === "number" ? Number(raw) : raw;
    while (next.length > 0 && next.at(-1) === null) next.pop();
    onChange(next);
  };
  return params.map((param, index) => (
    <Rule key={param.name} label={t(`resources.params.${param.name}`)} wide={param.kind === "text"}>
      {(id) => (
        <input
          id={id}
          type={param.kind === "number" ? "number" : "text"}
          step="any"
          value={args[index] === null || args[index] === undefined ? "" : String(args[index])}
          placeholder={String(param.default)}
          onChange={(event) => set(index, event.target.value, param.kind)}
          spellCheck={false}
          className={cn(INPUT_CLASS, "font-mono tabular-nums")}
        />
      )}
    </Rule>
  ));
}

/** The options of a "one of" field, written as a comma separated list. */
function OptionsInput({
  field,
  onChange,
}: {
  field: ResourceField;
  onChange: (field: ResourceField) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [text, setText] = useState(() => formatArgs(field.args).slice(1, -1));
  const numeric = field.type === "INTEGER" || field.type === "NUMBER";
  const options = parseArgs(text).filter((option) => option !== null);
  const invalid = options.length === 0 || (numeric && options.some((o) => typeof o !== "number"));
  const weighted = Boolean(field.weights);
  // One weight per option, in order: a new option starts at 1.
  const weights = field.args.map((_, at) => field.weights?.[at] ?? 1);
  const total = weights.reduce((sum, weight) => sum + (weight > 0 ? weight : 0), 0);

  return (
    <Rule label={t("resources.field.options")} wide>
      {(inputId) => (
        <div className="flex flex-col gap-3">
          <input
            id={inputId}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              const next = parseArgs(event.target.value).filter((option) => option !== null);
              const args = numeric
                ? next.filter((option) => typeof option === "number")
                : next.map(String);
              onChange({
                ...field,
                args,
                weights: field.weights ? args.map((_, at) => field.weights?.[at] ?? 1) : null,
              });
            }}
            placeholder={numeric ? "1, 2, 3" : t("resources.field.optionsPlaceholder")}
            aria-invalid={invalid}
            spellCheck={false}
            className={cn(INPUT_CLASS, "font-mono")}
          />
          {field.args.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              <Switch
                checked={weighted}
                onCheckedChange={(on) =>
                  onChange({ ...field, weights: on ? field.args.map(() => 1) : null })
                }
              />
              {t("resources.field.weighted")}
              <HelpHint label={t("resources.field.weighted")}>
                {t("resources.field.weightedHelp")}
              </HelpHint>
            </label>
          )}
          {weighted && field.args.length > 1 && (
            <ul className="flex max-w-xl flex-col gap-2">
              {field.args.map((option, at) => {
                const weight = weights[at] ?? 1;
                const share = total > 0 && weight > 0 ? weight / total : 0;
                return (
                  <li
                    // Options may repeat, so their place tells them apart.
                    // oxlint-disable-next-line react/no-array-index-key
                    key={`${String(option)}-${at}`}
                    className="grid grid-cols-[minmax(0,8rem)_4.5rem_minmax(0,1fr)_3rem] items-center gap-3"
                  >
                    <label
                      htmlFor={`${id}-${at}`}
                      className="truncate font-mono text-[13px] text-fg"
                      title={String(option)}
                    >
                      {String(option)}
                    </label>
                    <input
                      id={`${id}-${at}`}
                      type="number"
                      min={1}
                      max={1000}
                      step={1}
                      value={Number.isNaN(weight) ? "" : weight}
                      aria-invalid={!(weight >= 1 && weight <= 1000)}
                      onChange={(event) =>
                        onChange({
                          ...field,
                          weights: weights.map((value, index) =>
                            index === at ? event.target.valueAsNumber : value,
                          ),
                        })
                      }
                      className={cn(INPUT_CLASS, "tabular-nums")}
                    />
                    <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-line">
                      <span
                        className="block h-full rounded-full bg-brand transition-[width]"
                        style={{ width: `${share * 100}%` }}
                      />
                    </span>
                    <span className="text-right text-xs text-fg-muted tabular-nums">
                      {Math.round(share * 100)} %
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Rule>
  );
}

/** The value of a fixed field: text as typed, anything else as JSON. */
function FixedInput({
  field,
  onChange,
}: {
  field: ResourceField;
  onChange: (field: ResourceField) => void;
}) {
  const { t } = useTranslation();
  const asText = field.type === "STRING";
  const [text, setText] = useState(() =>
    asText ? textOf(field.value) : JSON.stringify(field.value ?? null),
  );
  const [invalid, setInvalid] = useState(false);
  if (field.type === "BOOLEAN") {
    return (
      <Rule label={t("resources.field.fixedValue")}>
        {(id) => (
          <span className="flex h-9 items-center">
            <Switch
              id={id}
              checked={field.value === true}
              onCheckedChange={(value) => onChange({ ...field, value })}
            />
          </span>
        )}
      </Rule>
    );
  }
  return (
    <Rule label={t("resources.field.fixedValue")} wide>
      {(id) => (
        <input
          id={id}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            if (asText) {
              onChange({ ...field, value: event.target.value });
              return;
            }
            try {
              const value: unknown = JSON.parse(event.target.value);
              const fits =
                field.type === "ARRAY"
                  ? Array.isArray(value)
                  : field.type === "INTEGER"
                    ? Number.isInteger(value)
                    : field.type === "NUMBER"
                      ? typeof value === "number"
                      : true;
              setInvalid(!fits);
              if (fits) onChange({ ...field, value });
            } catch {
              setInvalid(true);
            }
          }}
          aria-invalid={invalid}
          spellCheck={false}
          className={cn(INPUT_CLASS, "font-mono")}
        />
      )}
    </Rule>
  );
}

/**
 * The details of how a field makes its values, under its row: the generator's arguments, the
 * options of "one of", a fixed value, how many items a list has and what each one is, whether
 * values are unique, and an example.
 */
export function RulesPanel({
  field,
  onChange,
  siblings,
  canNest,
}: {
  field: ResourceField;
  onChange: (field: ResourceField) => void;
  siblings: ResourceSummary[];
  /** Whether a list's items may be objects, which adds a level of fields. */
  canNest: boolean;
}) {
  const { t } = useTranslation();
  const generator = field.generator ? GENERATOR_BY_KEY.get(field.generator) : undefined;
  const list = field.type === "ARRAY" && field.generator === null;
  const item = field.items ?? newField();
  const itemGenerator = item.generator ? GENERATOR_BY_KEY.get(item.generator) : undefined;
  const canBeUnique = UNIQUE_TYPES.includes(field.type) && field.generator !== FIXED;
  const example = generator?.example ?? itemGenerator?.example;

  return (
    <div className="grid grid-cols-2 gap-3 rounded-xl bg-subtle/60 p-3 sm:grid-cols-4">
      {list && (
        <>
          <ParamInputs
            params={[
              { name: "min", kind: "number", default: 1 },
              { name: "max", kind: "number", default: 3 },
            ]}
            args={field.args}
            onChange={(args) => onChange({ ...field, args })}
          />
          <Rule label={t("resources.field.itemType")}>
            {(id) => (
              <Select
                id={id}
                value={item.type}
                onValueChange={(type) =>
                  onChange({
                    ...field,
                    items: newField({ type, fields: type === "OBJECT" ? [] : undefined }),
                  })
                }
                options={FIELD_TYPES.filter(
                  (type) => type !== "ARRAY" && (canNest || type !== "OBJECT"),
                ).map((type) => ({
                  value: type,
                  label: t(`resources.types.${type}`),
                }))}
                size="sm"
              />
            )}
          </Rule>
          {item.type !== "OBJECT" && (
            <Rule label={t("resources.field.itemValues")}>
              {() => (
                <GeneratorPicker
                  field={item}
                  siblings={siblings}
                  label={t("resources.field.itemValues")}
                  onPick={(patch) => onChange({ ...field, items: applySource(item, patch) })}
                />
              )}
            </Rule>
          )}
          {item.generator === ONE_OF && (
            <OptionsInput
              key={`${item.type}-oneOf`}
              field={item}
              onChange={(items) => onChange({ ...field, items })}
            />
          )}
          {item.generator === FIXED && (
            <FixedInput
              key={`${item.type}-fixed`}
              field={item}
              onChange={(items) => onChange({ ...field, items })}
            />
          )}
          {itemGenerator && (
            <ParamInputs
              params={itemGenerator.params}
              args={item.args}
              onChange={(args) => onChange({ ...field, items: { ...item, args } })}
            />
          )}
        </>
      )}

      {generator && generator.category !== "source" && (
        <ParamInputs
          params={generator.params}
          args={field.args}
          onChange={(args) => onChange({ ...field, args })}
        />
      )}
      {field.generator === ONE_OF && (
        <OptionsInput key={`${field.type}-oneOf`} field={field} onChange={onChange} />
      )}
      {field.generator === FIXED && (
        <FixedInput key={`${field.type}-fixed`} field={field} onChange={onChange} />
      )}

      {(canBeUnique || example) && (
        <div className="col-span-full flex flex-wrap items-center justify-between gap-3">
          {canBeUnique ? (
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              <Switch
                checked={field.unique}
                onCheckedChange={(unique) => onChange({ ...field, unique })}
              />
              {t("resources.field.unique")}
            </label>
          ) : (
            <span />
          )}
          {example && (
            <span className="flex min-w-0 items-baseline gap-2 text-xs text-fg-subtle">
              {t("resources.field.example")}
              <span className="truncate font-mono text-[13px] text-fg-muted">{example}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
