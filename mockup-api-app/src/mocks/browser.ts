import { setupWorker } from "msw/browser";

import { handlers } from "./handlers";

/**
 * Starts the mock API in the browser. Requests to `/api` are answered by the handlers, and
 * everything else (pages, assets, Vite itself) goes to the network as usual.
 */
export async function startMocking(): Promise<void> {
  const worker = setupWorker(...handlers);
  await worker.start({
    quiet: true,
    onUnhandledFrame: "bypass",
  });
}
