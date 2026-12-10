import type { ReactNode } from "react";

import { IconError, IconInfo, IconSuccess } from "@/components/icons";
import { cn } from "@/lib/cn";

export type ToastTone = "success" | "error" | "info";

const ICONS = { success: IconSuccess, error: IconError, info: IconInfo } as const;
const ICON_COLORS: Record<ToastTone, string> = {
  success: "text-success",
  error: "text-danger",
  info: "text-fg-muted",
};

export interface ToastAction {
  label: string;
  onClick: () => void;
}

interface ToastCardProps {
  tone: ToastTone;
  title: string;
  description?: ReactNode;
  /** One button at the right, such as "Deshacer". */
  action?: ToastAction;
}

/** Look of a toast; shown through the `toast` helpers. */
export function ToastCard({ tone, title, description, action }: ToastCardProps) {
  const Icon = ICONS[tone];
  return (
    <div className="flex w-[min(360px,calc(100vw-2rem))] items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-overlay">
      <Icon className={cn("mt-0.5 size-4 shrink-0", ICON_COLORS[tone])} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-sm font-medium text-fg">{title}</p>
        {description && <p className="text-xs text-fg-muted">{description}</p>}
      </div>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="-my-1 shrink-0 rounded-md px-2.5 py-1 text-sm font-medium text-brand-text transition-colors hover:bg-subtle"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
