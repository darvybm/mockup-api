import type { ReactNode } from "react";
import { toast as sonner } from "sonner";

import { ToastCard, type ToastAction, type ToastTone } from "./ToastCard";

/** A toast with an action stays longer, so there is time to use it. */
const ACTION_DURATION_MS = 8000;

const show = (tone: ToastTone, title: string, description?: ReactNode, action?: ToastAction) =>
  sonner.custom(
    (id) => (
      <ToastCard
        tone={tone}
        title={title}
        description={description}
        action={
          action && {
            label: action.label,
            onClick: () => {
              sonner.dismiss(id);
              action.onClick();
            },
          }
        }
      />
    ),
    action ? { duration: ACTION_DURATION_MS } : undefined,
  );

/** Brief notifications, fully styled by us (Sonner only handles timing and stacking). */
export const toast = {
  success: (title: string, description?: ReactNode, action?: ToastAction) =>
    show("success", title, description, action),
  error: (title: string, description?: ReactNode, action?: ToastAction) =>
    show("error", title, description, action),
  info: (title: string, description?: ReactNode, action?: ToastAction) =>
    show("info", title, description, action),
};
