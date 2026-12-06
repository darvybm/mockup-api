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

/** Placeholder for lists with no items, failed loads and other "nothing to show" moments. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tone = "neutral",
  className,
}: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-14 text-center", className)}>
      <div
        className={cn(
          "mb-4 grid size-14 place-items-center rounded-2xl",
          tone === "danger" ? "bg-danger/10 text-danger" : "bg-brand-soft text-brand-text",
        )}
      >
        <Icon className="size-7" aria-hidden />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
