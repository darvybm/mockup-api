import { useFieldArray, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";

import { LIMITS, type EndpointFormValues } from "./endpoint-form";
import { Section } from "./Section";

/** Extra response headers as name and value pairs (Content-Type is set above). */
export function HeadersSection({ index }: { index: number }) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();
  const headers = useFieldArray({ control, name: `responses.${index}.headers` });

  return (
    <Section title={t("editor.headers.title")}>
      <div className="flex flex-wrap items-center gap-3 text-sm text-fg-subtle">
        <span className="rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-fg tabular-nums">
          {t("editor.headers.count", { count: headers.fields.length, max: LIMITS.headers })}
        </span>
        {headers.fields.length === 0 && t("editor.headers.empty")}
      </div>
      <ul className="flex flex-col gap-2">
        {headers.fields.map((field, headerIndex) => (
          <li key={field.id} className="flex items-center gap-2">
            <input
              {...register(`responses.${index}.headers.${headerIndex}.name`)}
              aria-label={t("editor.headers.name")}
              placeholder="X-Request-Id"
              spellCheck={false}
              className="h-10 w-2/5 rounded-xl border border-line bg-canvas px-3 font-mono text-sm outline-none focus:border-brand"
            />
            <input
              {...register(`responses.${index}.headers.${headerIndex}.value`)}
              aria-label={t("editor.headers.value")}
              placeholder="abc-123"
              spellCheck={false}
              className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 font-mono text-sm outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => headers.remove(headerIndex)}
              aria-label={t("editor.headers.remove")}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
            >
              <IconClose className="size-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => headers.append({ name: "", value: "" })}
        disabled={headers.fields.length >= LIMITS.headers}
        className="inline-flex h-9 w-fit items-center gap-2 rounded-xl border border-dashed border-line-strong px-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg disabled:opacity-50"
      >
        <IconPlus className="size-4" aria-hidden />
        {t("editor.headers.add")}
      </button>
    </Section>
  );
}
