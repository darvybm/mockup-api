import { IconClose, IconPlus } from "@/components/icons";

/** Editable name and value pairs, for the query and the headers of the request. */
export function PairsEditor({
  pairs,
  onChange,
  namePlaceholder,
  addLabel,
  removeLabel,
}: {
  pairs: [string, string][];
  onChange: (pairs: [string, string][]) => void;
  namePlaceholder: string;
  addLabel: string;
  removeLabel: string;
}) {
  const update = (index: number, at: 0 | 1, value: string) =>
    onChange(
      pairs.map((pair, current): [string, string] =>
        current === index ? (at === 0 ? [value, pair[1]] : [pair[0], value]) : pair,
      ),
    );
  return (
    <div className="flex flex-col gap-2">
      {pairs.map(([name, value], index) => (
        // oxlint-disable-next-line no-array-index-key -- rows have no identity besides their place
        <div key={index} className="flex items-center gap-2">
          <input
            value={name}
            onChange={(event) => update(index, 0, event.target.value)}
            placeholder={namePlaceholder}
            aria-label={namePlaceholder}
            spellCheck={false}
            className="h-9 w-2/5 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none focus:border-brand"
          />
          <input
            value={value}
            onChange={(event) => update(index, 1, event.target.value)}
            placeholder="valor"
            aria-label={`${name || namePlaceholder}: valor`}
            spellCheck={false}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none focus:border-brand"
          />
          <button
            type="button"
            onClick={() => onChange(pairs.filter((_pair, current) => current !== index))}
            aria-label={removeLabel}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger"
          >
            <IconClose className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...pairs, ["", ""]])}
        className="inline-flex h-9 w-fit items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg"
      >
        <IconPlus className="size-4" aria-hidden />
        {addLabel}
      </button>
    </div>
  );
}
