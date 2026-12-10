import type { ComponentType, ReactNode, SVGProps } from "react";

import { cn } from "@/lib/cn";

interface EmptyStateProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description?: ReactNode;
  /** Usually the primary action that fills the empty space, such as "Create project". */
  action?: ReactNode;
  tone?: "neutral" | "danger";
  className?: string;
}

/**
 * Placeholder for lists with no items, failed loads and other "nothing to show" moments: quiet,
 * a line icon over the text, as the inspector's "listening" state.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = "neutral",
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-16 text-center", className)}>
      <Icon
        className={cn("mb-1 size-6", tone === "danger" ? "text-danger" : "text-fg-subtle")}
        aria-hidden
      />
      <h3 className="text-[15px] font-medium text-fg">{title}</h3>
      {description && <p className="max-w-sm text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
