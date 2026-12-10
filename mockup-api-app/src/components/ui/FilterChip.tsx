import { IconClose } from "@/components/icons";

/** An active filter under a toolbar: what it filters, its value, and an X to remove it. */
export function FilterChip({
  name,
  label,
  removeLabel,
  onRemove,
}: {
  /** What the filter is ("Endpoint"), shown muted before the value. */
  name?: string;
  label: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-lg bg-subtle pr-1 pl-2.5 text-xs">
      {name && <span className="shrink-0 text-fg-subtle">{name}</span>}
      <span className="truncate font-medium text-fg">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={removeLabel}
        className="grid size-5 shrink-0 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-line hover:text-fg"
      >
        <IconClose className="size-3" aria-hidden />
      </button>
    </span>
  );
}
