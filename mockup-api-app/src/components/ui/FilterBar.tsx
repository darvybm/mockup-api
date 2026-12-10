import type { ReactNode } from "react";

/**
 * The toolbar of every list: its filter tabs on the left, sitting on a thin rule, and the search,
 * menus and order on the right. On a phone the tools go first and the tabs stay on the rule.
 */
export function FilterBar({ filters, children }: { filters?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-b border-line md:flex-row md:items-end md:justify-between md:gap-6">
      <div className="min-w-0">{filters}</div>
      {children && (
        <div className="flex min-w-0 flex-wrap items-center gap-1 pb-2 max-md:[&>*:first-child]:basis-full">
          {children}
        </div>
      )}
    </div>
  );
}
