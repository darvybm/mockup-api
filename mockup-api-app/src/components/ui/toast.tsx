import type { ReactNode } from "react";
import { toast as sonner } from "sonner";

import { ToastCard } from "./ToastCard";

/** Brief notifications, fully styled by us (Sonner only handles timing and stacking). */
export const toast = {
  success: (title: string, description?: ReactNode) =>
    sonner.custom(() => <ToastCard tone="success" title={title} description={description} />),
  error: (title: string, description?: ReactNode) =>
    sonner.custom(() => <ToastCard tone="error" title={title} description={description} />),
  info: (title: string, description?: ReactNode) =>
    sonner.custom(() => <ToastCard tone="info" title={title} description={description} />),
};
