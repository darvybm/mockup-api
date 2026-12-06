import type { ReactNode } from "react";

import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "brand" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  neutral: "bg-chip text-fg-muted",
  brand: "bg-brand-soft text-brand-soft-fg",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  danger: "bg-danger/12 text-danger",
};

interface BadgeProps {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  /** Shows a small colored dot before the text, for statuses. */
  dot?: boolean;
}

export function Badge({ tone = "neutral", children, className, dot = false }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

type HttpMethod = Schemas["EndpointDetailResponse"]["method"];

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: "text-method-get",
  POST: "text-method-post",
  PUT: "text-method-put",
  PATCH: "text-method-patch",
  DELETE: "text-method-delete",
};

/** HTTP method in its color, aligned to a fixed width so lists of routes line up. */
export function MethodBadge({ method, className }: { method: HttpMethod; className?: string }) {
  return (
    <span
      className={cn(
        "inline-block min-w-14 font-mono text-xs font-semibold tracking-wide",
        METHOD_COLORS[method],
        className,
      )}
    >
      {method}
    </span>
  );
}

/** HTTP status code tinted by class: 2xx success, 3xx neutral, 4xx warning, 5xx danger. */
export function StatusBadge({ status }: { status: number }) {
  const tone: Tone =
    status >= 500
      ? "danger"
      : status >= 400
        ? "warning"
        : status >= 200 && status < 300
          ? "success"
          : "neutral";
  return (
    <Badge tone={tone} className="font-mono">
      {status}
    </Badge>
  );
}
