import { Dialog as DialogPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconClose } from "@/components/icons";
import { cn } from "@/lib/cn";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

interface DialogContentProps {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons shown at the bottom, usually a cancel and a confirm action. */
  footer?: ReactNode;
  className?: string;
}

/** Centered modal with a title, optional description and footer. Escape and outside click close it. */
export function DialogContent({
  title,
  description,
  children,
  footer,
  className,
}: DialogContentProps) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col",
          "rounded-xl border border-line bg-surface shadow-overlay data-[state=open]:animate-pop-in",
          className,
        )}
      >
        <div
          className={cn(
            "flex items-start justify-between gap-4 px-6 pt-5",
            // A confirmation (no body) gets its room under the text instead.
            !children && "pb-5",
          )}
        >
          <div className="flex flex-col gap-1">
            <DialogPrimitive.Title className="text-base font-semibold">
              {title}
            </DialogPrimitive.Title>
            {description ? (
              <DialogPrimitive.Description className="text-sm text-fg-muted">
                {description}
              </DialogPrimitive.Description>
            ) : (
              <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            className="-mt-1 -mr-2 rounded-md p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            aria-label={t("common.close")}
          >
            <IconClose className="size-4" />
          </DialogPrimitive.Close>
        </div>
        {children && <div className="overflow-y-auto px-6 py-4">{children}</div>}
        {footer && (
          <div
            className={cn(
              "flex justify-end gap-2 px-6",
              children ? "border-t border-line py-4" : "pt-1 pb-5",
            )}
          >
            {footer}
          </div>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
