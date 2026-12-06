import { Dialog as DialogPrimitive } from "radix-ui";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Outlet, useParams } from "react-router";

import { useCurrentUser } from "@/features/auth/api";

import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

/**
 * Console frame: a fixed sidebar on large screens, a slide-in drawer on small ones, the top bar,
 * and the page content.
 */
export function AppShell() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const { projectId } = useParams();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh lg:pl-64">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line bg-canvas lg:block">
        <Sidebar user={user} projectId={projectId} />
      </aside>

      <DialogPrimitive.Root open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-overlay data-[state=open]:animate-fade-in lg:hidden" />
          <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r border-line bg-canvas shadow-overlay data-[state=open]:animate-slide-in-left lg:hidden">
            <DialogPrimitive.Title className="sr-only">{t("nav.main")}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {t("nav.main")}
            </DialogPrimitive.Description>
            <Sidebar user={user} projectId={projectId} onNavigate={() => setMenuOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      <Topbar projectId={projectId} onOpenMenu={() => setMenuOpen(true)} />

      {/* Where the sidebar's edge meets the top bar's, a small "+" as in the landing's grid. */}
      <span
        aria-hidden
        className="pointer-events-none fixed top-14 left-64 z-40 hidden size-3 -translate-1/2 lg:block"
      >
        <span className="absolute top-1/2 left-0 h-px w-full -translate-y-1/2 bg-fg-subtle/60" />
        <span className="absolute top-0 left-1/2 h-full w-px -translate-x-1/2 bg-fg-subtle/60" />
      </span>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
