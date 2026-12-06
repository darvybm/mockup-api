import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type Tone = "danger" | "info";

const TONES: Record<Tone, string> = {
  danger: "border-danger/30 bg-danger/8 text-danger",
  info: "border-line bg-subtle text-fg-muted",
};

interface AlertProps {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}

export function Alert({ tone = "info", children, className }: AlertProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("rounded-md border px-3 py-2.5 text-sm", TONES[tone], className)}
    >
      {children}
    </div>
  );
}
