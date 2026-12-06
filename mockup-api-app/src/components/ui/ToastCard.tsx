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

interface ToastCardProps {
  tone: ToastTone;
  title: string;
  description?: ReactNode;
}

/** Look of a toast; shown through the `toast` helpers. */
export function ToastCard({ tone, title, description }: ToastCardProps) {
  const Icon = ICONS[tone];
  return (
    <div className="flex w-[min(360px,calc(100vw-2rem))] items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-overlay">
      <Icon className={cn("mt-0.5 size-4 shrink-0", ICON_COLORS[tone])} aria-hidden />
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-medium text-fg">{title}</p>
        {description && <p className="text-xs text-fg-muted">{description}</p>}
      </div>
    </div>
  );
}
