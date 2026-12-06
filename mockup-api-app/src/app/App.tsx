import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { Toaster } from "@/components/ui/Toaster";
import { TooltipProvider } from "@/components/ui/Tooltip";

import { createQueryClient } from "./query-client";
import { routes } from "./routes";

// The condition is inline so production builds can remove the mocks entirely.
const MockToolbar =
  import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === "true"
    ? lazy(() => import("@/mocks/MockToolbar").then((module) => ({ default: module.MockToolbar })))
    : null;

export function App() {
  const [queryClient] = useState(createQueryClient);
  const [router] = useState(() => createBrowserRouter(routes));

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={300}>
        <RouterProvider router={router} />
        <Toaster />
      </TooltipProvider>
      <Suspense fallback={null}>{MockToolbar && <MockToolbar />}</Suspense>
    </QueryClientProvider>
  );
}
