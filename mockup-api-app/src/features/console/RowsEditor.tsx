import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";
import { cn } from "@/lib/cn";

import { row, type Row } from "./console-request";

const cell =
  "h-9 min-w-0 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none transition-colors placeholder:text-fg-subtle focus:border-brand";

/** Query parameters or headers as rows that can be turned off without deleting them. */
export function RowsEditor({
  rows,
  onChange,
  namePlaceholder,
  addLabel,
}: {
  rows: Row[];
  onChange: (rows: Row[]) => void;
  namePlaceholder: string;
  addLabel: string;
}) {
  const { t } = useTranslation();
  const update = (index: number, patch: Partial<Row>) =>
    onChange(rows.map((item, current) => (current === index ? { ...item, ...patch } : item)));

  return (
    <div className="flex flex-col gap-2">
      {rows.map((item, index) => (
        // oxlint-disable-next-line no-array-index-key -- rows have no identity besides their place
        <div key={index} className="group flex items-center gap-2">
          <input
            type="checkbox"
            checked={item.enabled}
            onChange={(event) => update(index, { enabled: event.target.checked })}
            aria-label={t("console.enableRow", { name: item.name || namePlaceholder })}
            className="size-4 shrink-0 cursor-pointer accent-brand"
          />
          <input
            value={item.name}
            onChange={(event) => update(index, { name: event.target.value })}
            placeholder={namePlaceholder}
            aria-label={namePlaceholder}
            spellCheck={false}
            className={cn(cell, "w-2/5", !item.enabled && "text-fg-subtle line-through")}
          />
          <input
            value={item.value}
            onChange={(event) => update(index, { value: event.target.value })}
            placeholder={t("console.value")}
            aria-label={t("console.valueOf", { name: item.name || namePlaceholder })}
            spellCheck={false}
            className={cn(cell, "flex-1", !item.enabled && "text-fg-subtle")}
          />
          <button
            type="button"
            onClick={() => onChange(rows.filter((_item, current) => current !== index))}
            aria-label={t("editor.test.remove")}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle opacity-60 transition group-hover:opacity-100 hover:bg-subtle hover:text-danger"
          >
            <IconClose className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...rows, row("", "")])}
        className="ml-6 inline-flex h-8 w-fit items-center gap-1.5 rounded-lg px-2 text-sm text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
      >
        <IconPlus className="size-4" aria-hidden />
        {addLabel}
      </button>
    </div>
  );
}
