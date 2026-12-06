import { Toaster as SonnerToaster } from "sonner";

/** Where toasts appear; render it once near the root (see App). */
export function Toaster() {
  return <SonnerToaster position="bottom-right" gap={8} toastOptions={{ unstyled: true }} />;
}
