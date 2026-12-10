import { useTranslation } from "react-i18next";

import { IconChevronLeft, IconChevronRight } from "@/components/icons";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";

import { pageWindow } from "./page-window";

const SIZES = ["20", "50", "100"] as const;

/** Where a list is: "1-20 de 80", the pages around the current one, and how many per page. */
export function Pagination({
  page,
  size,
  total,
  onPageChange,
  onSizeChange,
}: {
  /** From 0. */
  page: number;
  size: number;
  total: number;
  onPageChange: (page: number) => void;
  onSizeChange: (size: number) => void;
}) {
  const { t } = useTranslation();
  const totalPages = Math.max(1, Math.ceil(total / size));
  const first = total === 0 ? 0 : page * size + 1;
  const last = Math.min(total, (page + 1) * size);
  const step =
    "grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:pointer-events-none disabled:opacity-40";

  return (
    <nav
      aria-label={t("pagination.label")}
      className="flex flex-wrap items-center justify-between gap-3 text-sm"
    >
      <span className="text-fg-muted tabular-nums">
        {t("pagination.range", { first, last, total })}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page === 0}
            aria-label={t("pagination.previous")}
            className={step}
          >
            <IconChevronLeft className="size-4" aria-hidden />
          </button>
          {pageWindow(page, totalPages).map((at, index) =>
            at === null ? (
              <span
                // Gaps have no identity of their own; their place in the list is enough.
                // oxlint-disable-next-line react/no-array-index-key
                key={`gap-${index}`}
                aria-hidden
                className="grid w-6 place-items-center text-fg-subtle"
              >
                …
              </span>
            ) : (
              <button
                key={at}
                type="button"
                onClick={() => onPageChange(at)}
                aria-current={at === page ? "page" : undefined}
                aria-label={t("pagination.page", { page: at + 1 })}
                className={cn(
                  "h-9 min-w-9 rounded-lg px-2 tabular-nums transition-colors",
                  at === page
                    ? "bg-fg font-semibold text-canvas"
                    : "text-fg-muted hover:bg-subtle hover:text-fg",
                )}
              >
                {at + 1}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages - 1}
            aria-label={t("pagination.next")}
            className={step}
          >
            <IconChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        <Select
          value={SIZES.find((option) => option === String(size)) ?? SIZES[0]}
          onValueChange={(next) => onSizeChange(Number(next))}
          options={SIZES.map((option) => ({
            value: option,
            label: t("pagination.perPage", { count: Number(option) }),
          }))}
          aria-label={t("pagination.size")}
          size="sm"
          variant="ghost"
        />
      </div>
    </nav>
  );
}
