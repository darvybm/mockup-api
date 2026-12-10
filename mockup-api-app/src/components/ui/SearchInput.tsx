import { useTranslation } from "react-i18next";
import type { ReactNode, Ref } from "react";

import { IconClose, IconSearch } from "@/components/icons";
import { cn } from "@/lib/cn";

/**
 * The search box of list toolbars: 44px high like the other toolbar controls (36px when "sm"), with the icon
 * turning brand on focus. A hint, such as the "/" shortcut, can sit on the right.
 */
export function SearchInput({
  value,
  onChange,
  label,
  hint,
  ref,
  size = "md",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Placeholder and accessible name. */
  label: string;
  /** Shown on the right while the box is not focused. */
  hint?: ReactNode;
  ref?: Ref<HTMLInputElement>;
  /** "sm" is 36px high, for compact toolbars. */
  size?: "sm" | "md";
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("group/search relative min-w-0", className)}>
      <IconSearch
        aria-hidden
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-y-1/2 text-fg-subtle transition-colors group-focus-within/search:text-brand",
          size === "sm" ? "left-3 size-4" : "left-3.5 size-[18px]",
        )}
      />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        aria-label={label}
        className={cn(
          "w-full border border-transparent bg-subtle transition-colors outline-none placeholder:text-fg-subtle hover:border-line focus:border-brand focus:bg-surface [&::-webkit-search-cancel-button]:appearance-none",
          size === "sm" ? "h-9 rounded-lg pl-9 text-sm" : "h-10 rounded-xl pl-10 text-sm",
          hint || value ? "pr-10" : "pr-3",
        )}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label={t("common.clearSearch")}
          className={cn(
            "absolute top-1/2 right-2 grid -translate-y-1/2 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg",
            size === "sm" ? "size-6" : "size-7",
          )}
        >
          <IconClose className="size-4" aria-hidden />
        </button>
      ) : (
        hint && (
          <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 transition-opacity group-focus-within/search:opacity-0">
            {hint}
          </span>
        )
      )}
    </div>
  );
}
