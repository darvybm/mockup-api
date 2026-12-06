import type { EditorView } from "@uiw/react-codemirror";
import type { TFunction } from "i18next";
import { useRef } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconSuccess, IconWarning } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Switch } from "@/components/ui/Switch";
import { InDevelopment } from "@/features/landing/InDevelopment";
import { cn } from "@/lib/cn";

import { CodeEditor, type Variable } from "./CodeEditor";
import { pathParams, type EndpointFormValues } from "./endpoint-form";
import { Section } from "./Section";
import { hasVariable, withoutVariables } from "./template-variables";

/** Template variables suggested for the body: request data, fake data and helpers. */
function suggestions(params: string[], t: TFunction): Variable[] {
  return [
    ...params.map((param) => ({
      name: `request.path.${param}`,
      detail: t("editor.body.vars.path"),
    })),
    { name: "request.query.page", detail: t("editor.body.vars.query") },
    { name: "request.header.X-Role", detail: t("editor.body.vars.header") },
    { name: "request.body.name", detail: t("editor.body.vars.body") },
    { name: "faker.person.fullName", detail: t("editor.body.vars.fullName") },
    { name: "faker.internet.email", detail: t("editor.body.vars.email") },
    { name: "uuid", detail: t("editor.body.vars.uuid") },
    { name: "now", detail: t("editor.body.vars.now") },
  ];
}

const isJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/**
 * The response body in a code editor, with a JSON check, a one-click formatter, and template
 * variables that insert at the cursor or autocomplete after "{{".
 */
export function BodySection({ index, error }: { index: number; error: string | undefined }) {
  const { t } = useTranslation();
  const { control, setValue } = useFormContext<EndpointFormValues>();
  const [body, contentType, templated, path] = useWatch({
    control,
    name: [
      `responses.${index}.body`,
      `responses.${index}.contentType`,
      `responses.${index}.templated`,
      "pathTemplate",
    ],
  });
  const view = useRef<EditorView | null>(null);
  const json = /json/i.test(contentType);
  const valid = body.trim() === "" || isJson(templated ? withoutVariables(body) : body);
  const variables = suggestions(pathParams(path), t);

  // The editor's change handler turns template mode on when the text gains a variable.
  const insert = (variable: string) => {
    const editor = view.current;
    if (!editor) return;
    const { from, to } = editor.state.selection.main;
    editor.dispatch({
      changes: { from, to, insert: variable },
      selection: { anchor: from + variable.length },
    });
    editor.focus();
  };

  const format = () => {
    if (isJson(body)) {
      setValue(`responses.${index}.body`, JSON.stringify(JSON.parse(body), null, 2), {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  return (
    <Section title={t("editor.body.title")}>
      {/* Template variables, one click away, above the editor. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 flex items-center gap-2 text-xs font-medium text-fg-muted">
          {t("editor.body.variables")}
          <HelpHint label={t("editor.body.variablesHelpLabel")}>
            {t("editor.body.variablesHint", { open: "{{" })}
          </HelpHint>
          <InDevelopment />
        </span>
        {variables
          .map(({ name }) => `{{${name}}}`)
          .map((variable) => (
            <button
              key={variable}
              type="button"
              onClick={() => insert(variable)}
              title={t("editor.body.insert")}
              className={cn(
                "rounded-full border px-2.5 py-1 font-mono text-[11px] transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand-text",
                templated ? "border-line-strong text-fg-muted" : "border-line text-fg-subtle",
              )}
            >
              {variable}
            </button>
          ))}
      </div>

      {/* A light editor with a border, so it reads as a field to type in; its toolbar on top. */}
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border bg-surface transition-colors focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--color-brand-soft)]",
          error ? "border-danger" : "border-line-strong hover:border-fg-subtle",
        )}
      >
        <div className="flex h-10 items-center justify-between gap-3 border-b border-line bg-canvas px-3 text-xs">
          <span className="flex items-center gap-3">
            {json &&
              (valid ? (
                <span className="flex items-center gap-1.5 font-medium text-success">
                  <IconSuccess className="size-4" aria-hidden />
                  {t("editor.body.validJson")}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 font-medium text-danger">
                  <IconWarning className="size-4" aria-hidden />
                  {t("editor.body.invalidJson")}
                </span>
              ))}
          </span>
          <span className="flex items-center gap-2">
            {json && (
              <button
                type="button"
                onClick={format}
                disabled={!isJson(body)}
                className="rounded-md px-2 py-1 font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-40"
              >
                {t("editor.body.format")}
              </button>
            )}
            <Controller
              control={control}
              name={`responses.${index}.templated`}
              render={({ field }) => (
                <label className="flex items-center gap-2 rounded-md px-2 py-1 text-fg-muted">
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    className="scale-90"
                  />
                  {t("editor.body.templated")}
                </label>
              )}
            />
          </span>
        </div>
        <Controller
          control={control}
          name={`responses.${index}.body`}
          render={({ field }) => (
            <CodeEditor
              value={field.value}
              onChange={(next) => {
                field.onChange(next);
                // Typing a variable turns template mode on, as inserting one does.
                if (!templated && hasVariable(next)) {
                  setValue(`responses.${index}.templated`, true, { shouldDirty: true });
                }
              }}
              onBlur={field.onBlur}
              onReady={(editor) => {
                view.current = editor;
              }}
              language={json ? "json" : "text"}
              errorMessage={t("editor.body.invalidHere")}
              variables={variables}
              label={t("editor.body.title")}
              invalid={Boolean(error)}
            />
          )}
        />
      </div>
      {error && <p className="text-xs text-danger">{error}</p>}
    </Section>
  );
}
