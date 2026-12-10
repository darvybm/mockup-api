import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";

import {
  LIMITS,
  newRule,
  operatorNeedsValue,
  pathParams,
  RULE_OPERATORS,
  RULE_SOURCES,
  type EndpointFormValues,
} from "./endpoint-form";
import { responseSummary } from "./rule-summary";
import { Section } from "./Section";

const KEY_PLACEHOLDER = {
  HEADER: "X-Role",
  QUERY: "page",
  PATH_PARAM: "id",
  BODY: "$.qty",
} as const;

/**
 * When a conditional response answers: all or any of its rules, each one a source, key,
 * operator and value, with the whole condition read back in plain words.
 */
export function RulesSection({
  index,
  errorOf,
}: {
  index: number;
  errorOf: (path: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();
  const rules = useFieldArray({ control, name: `responses.${index}.rules` });
  const response = useWatch({ control, name: `responses.${index}` });
  const params = pathParams(useWatch({ control, name: "pathTemplate" }));
  const listId = `path-params-${index}`;

  return (
    <Section title={t("editor.rules.title")}>
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <span className="mr-2 rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-fg tabular-nums">
          {t("editor.rules.count", { count: rules.fields.length, max: LIMITS.rules })}
        </span>
        {t("editor.rules.answerWhen")}
        <Controller
          control={control}
          name={`responses.${index}.matchMode`}
          render={({ field }) => (
            <span className="inline-flex rounded-xl bg-subtle p-1">
              {(["ALL", "ANY"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={field.value === mode}
                  onClick={() => field.onChange(mode)}
                  className={cn(
                    "rounded-lg px-3 py-1 text-sm transition-colors",
                    field.value === mode
                      ? "bg-surface font-medium text-fg shadow-card"
                      : "text-fg-muted hover:text-fg",
                  )}
                >
                  {t(`editor.rules.mode.${mode}`)}
                </button>
              ))}
            </span>
          )}
        />
        {t("editor.rules.ofTheRules")}
      </div>

      <datalist id={listId} aria-label={t("editor.params")}>
        {params.map((param) => (
          <option key={param} value={param}>
            {param}
          </option>
        ))}
      </datalist>

      <ul className="flex flex-col gap-2">
        {rules.fields.map((field, ruleIndex) => {
          const rule = response.rules[ruleIndex] ?? field;
          const base = `responses.${index}.rules.${ruleIndex}`;
          const keyError = errorOf(`${base}.key`);
          const valueError = errorOf(`${base}.value`);
          return (
            <li key={field.id} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2">
                <span className="w-6 shrink-0 text-center text-xs font-medium text-fg-subtle">
                  {ruleIndex === 0
                    ? t("editor.rules.if")
                    : t(response.matchMode === "ALL" ? "editor.rules.and" : "editor.rules.or")}
                </span>
                <Controller
                  control={control}
                  name={`responses.${index}.rules.${ruleIndex}.source`}
                  render={({ field: source }) => (
                    <Select
                      aria-label={t("editor.rules.source")}
                      value={source.value}
                      onValueChange={source.onChange}
                      options={RULE_SOURCES.map((option) => ({
                        value: option,
                        label: t(`editor.rules.sources.${option}`),
                      }))}
                      className="h-9 w-40 rounded-lg"
                    />
                  )}
                />
                <input
                  {...register(`responses.${index}.rules.${ruleIndex}.key`)}
                  list={rule.source === "PATH_PARAM" ? listId : undefined}
                  aria-label={t("editor.rules.key")}
                  aria-invalid={Boolean(keyError)}
                  placeholder={KEY_PLACEHOLDER[rule.source]}
                  spellCheck={false}
                  className={cn(
                    "h-9 w-40 rounded-lg border bg-surface px-3 font-mono text-sm outline-none focus:border-brand",
                    keyError ? "border-danger" : "border-line",
                  )}
                />
                <Controller
                  control={control}
                  name={`responses.${index}.rules.${ruleIndex}.operator`}
                  render={({ field: operator }) => (
                    <Select
                      aria-label={t("editor.rules.operator")}
                      value={operator.value}
                      onValueChange={operator.onChange}
                      options={RULE_OPERATORS.map((option) => ({
                        value: option,
                        label: t(`editor.rules.operators.${option}`),
                      }))}
                      className="h-9 w-40 rounded-lg"
                    />
                  )}
                />
                {operatorNeedsValue(rule.operator) && (
                  <input
                    {...register(`responses.${index}.rules.${ruleIndex}.value`)}
                    aria-label={t("editor.rules.value")}
                    aria-invalid={Boolean(valueError)}
                    placeholder={rule.operator === "REGEX" ? "^admin|root$" : "admin"}
                    spellCheck={false}
                    className={cn(
                      "h-9 min-w-32 flex-1 rounded-lg border bg-surface px-3 font-mono text-sm outline-none focus:border-brand",
                      valueError ? "border-danger" : "border-line",
                    )}
                  />
                )}
                <button
                  type="button"
                  onClick={() => rules.remove(ruleIndex)}
                  aria-label={t("editor.rules.remove")}
                  className="ml-auto grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
                >
                  <IconClose className="size-4" aria-hidden />
                </button>
              </div>
              {(keyError ?? valueError) && (
                <p className="px-9 text-xs text-danger">{keyError ?? valueError}</p>
              )}
            </li>
          );
        })}
      </ul>

      {errorOf(`responses.${index}.rules`) && (
        <p className="text-xs text-danger">{errorOf(`responses.${index}.rules`)}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => rules.append(newRule())}
          disabled={rules.fields.length >= LIMITS.rules}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-dashed border-line-strong px-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg disabled:opacity-50"
        >
          <IconPlus className="size-4" aria-hidden />
          {t("editor.rules.add")}
        </button>
        {response.rules.length > 0 && (
          <p className="min-w-0 flex-1 text-right text-xs text-fg-muted italic">
            {responseSummary(response, t)}
          </p>
        )}
      </div>
    </Section>
  );
}
