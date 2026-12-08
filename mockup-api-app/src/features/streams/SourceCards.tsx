import { useTranslation } from "react-i18next";

import { NavResources, TabFields } from "@/components/icons";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

type Source = Schemas["StreamSource"];

const SOURCES = ["FIELDS", "RESOURCE"] as const satisfies readonly Source[];
const SOURCE_ICON = { FIELDS: TabFields, RESOURCE: NavResources } as const;

/** Where a stream's events come from, as two radio cards: its own fields or a resource. */
export function SourceCards({
  value,
  onChange,
  name,
}: {
  value: Source;
  onChange: (source: Source) => void;
  name: string;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{t("streams.create.origin")}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {SOURCES.map((option) => {
          const Icon = SOURCE_ICON[option];
          const selected = option === value;
          return (
            <label
              key={option}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                selected ? "border-brand bg-brand-soft/40" : "border-line hover:border-line-strong",
              )}
            >
              <input
                type="radio"
                name={name}
                value={option}
                checked={selected}
                onChange={() => onChange(option)}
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
  );
}
