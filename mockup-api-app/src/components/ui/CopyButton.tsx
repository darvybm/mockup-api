import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconCopy } from "@/components/icons";
import { cn } from "@/lib/cn";

interface CopyButtonProps {
  value: string;
  /** Accessible name; defaults to "Copiar". */
  label?: string;
  className?: string;
}

/** Copies `value` to the clipboard and shows a check mark for a moment. */
export function CopyButton({ value, label, className }: CopyButtonProps) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={copied ? t("common.copied") : (label ?? t("common.copy"))}
      className={cn(
        "inline-flex size-7 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg",
        className,
      )}
    >
      {copied ? <IconCheck className="size-4 text-success" /> : <IconCopy className="size-4" />}
    </button>
  );
}
