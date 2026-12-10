import { Navigate, type RouteObject } from "react-router";

import { PagePlaceholder } from "@/components/layout/PagePlaceholder";
import type { PageHandle } from "@/components/layout/navigation";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { LandingPage } from "@/features/landing/LandingPage";

const page = (titleKey: PageHandle["titleKey"]): PageHandle => ({ titleKey });

/** Screens still in design share one placeholder; each is replaced by its real page. */
const placeholder = (path: string, titleKey: PageHandle["titleKey"]): RouteObject => ({
  path,
  handle: page(titleKey),
  Component: PagePlaceholder,
});

/**
 * Public pages live at the root; the console lives under `/app` and requires a session. Console
 * screens load on demand, so visiting the landing page does not download the whole console.
 * The paths `/api`, `/m` and the API docs belong to the server and never reach the app.
 */
export const routes: RouteObject[] = [
  { path: "/", element: <LandingPage /> },
  {
    path: "/docs/:publicId",
    lazy: async () => ({
      Component: (await import("@/features/docs/PublicDocsPage")).PublicDocsPage,
    }),
  },
  {
    path: "/login",
    lazy: async () => ({ Component: (await import("@/features/auth/LoginPage")).LoginPage }),
  },
  {
    path: "/app",
    element: <RequireAuth />,
    children: [
      {
        lazy: async () => ({ Component: (await import("@/components/layout/AppShell")).AppShell }),
        children: [
          { index: true, element: <Navigate to="projects" replace /> },
          {
            path: "projects",
            handle: page("nav.projects"),
            lazy: async () => ({
              Component: (await import("@/features/projects/ProjectsPage")).ProjectsPage,
            }),
          },
          {
            path: "projects/:projectId",
            children: [
              {
                index: true,
                handle: page("nav.overview"),
                lazy: async () => ({
                  Component: (await import("@/features/overview/OverviewPage")).OverviewPage,
                }),
              },
              {
                path: "resources",
                handle: page("nav.resources"),
                lazy: async () => ({
                  Component: (await import("@/features/resources/ResourcesPage")).ResourcesPage,
                }),
              },
              {
                path: "resources/:resourceId",
                handle: page("nav.resources"),
                lazy: async () => ({
                  Component: (await import("@/features/resources/ResourceDetailPage"))
                    .ResourceDetailPage,
                }),
              },
              {
                path: "endpoints",
                handle: page("nav.endpoints"),
                lazy: async () => ({
                  Component: (await import("@/features/endpoints/EndpointsPage")).EndpointsPage,
                }),
              },
              {
                path: "endpoints/:endpointId",
                handle: page("nav.endpoints"),
                lazy: async () => ({
                  Component: (await import("@/features/endpoints/editor/EndpointEditorPage"))
                    .EndpointEditorPage,
                }),
              },
              {
                path: "streams",
                handle: page("nav.streams"),
                lazy: async () => ({
                  Component: (await import("@/features/streams/StreamsPage")).StreamsPage,
                }),
              },
              {
                path: "streams/:streamId",
                handle: page("nav.streams"),
                lazy: async () => ({
                  Component: (await import("@/features/streams/StreamDetailPage")).StreamDetailPage,
                }),
              },
              {
                path: "webhooks",
                handle: page("nav.webhooks"),
                lazy: async () => ({
                  Component: (await import("@/features/webhooks/WebhooksPage")).WebhooksPage,
                }),
              },
              {
                path: "webhooks/:webhookId",
                handle: page("nav.webhooks"),
                lazy: async () => ({
                  Component: (await import("@/features/webhooks/WebhookDetailPage"))
                    .WebhookDetailPage,
                }),
              },
              {
                path: "scenarios",
                handle: page("nav.scenarios"),
                lazy: async () => ({
                  Component: (await import("@/features/scenarios/ScenariosPage")).ScenariosPage,
                }),
              },
              {
                path: "scenarios/:scenarioId",
                handle: page("nav.scenarios"),
                lazy: async () => ({
                  Component: (await import("@/features/scenarios/ScenarioDetailPage"))
                    .ScenarioDetailPage,
                }),
              },
              {
                path: "console",
                handle: page("nav.console"),
                lazy: async () => ({
                  Component: (await import("@/features/console/ConsolePage")).ConsolePage,
                }),
              },
              {
                path: "inspector",
                handle: page("nav.inspector"),
                lazy: async () => ({
                  Component: (await import("@/features/inspector/InspectorPage")).InspectorPage,
                }),
              },
              {
                path: "snapshots",
                handle: page("nav.snapshots"),
                lazy: async () => ({
                  Component: (await import("@/features/snapshots/SnapshotsPage")).SnapshotsPage,
                }),
              },
              {
                path: "docs",
                handle: page("nav.docs"),
                lazy: async () => ({
                  Component: (await import("@/features/docs/DocsPage")).DocsPage,
                }),
              },
              {
                path: "settings",
                handle: page("nav.settings"),
                lazy: async () => ({
                  Component: (await import("@/features/settings/ProjectSettingsPage"))
                    .ProjectSettingsPage,
                }),
              },
            ],
          },
          {
            path: "account",
            handle: page("nav.account"),
            lazy: async () => ({
              Component: (await import("@/features/account/AccountPage")).AccountPage,
            }),
          },
          {
            path: "admin",
            lazy: async () => ({
              Component: (await import("@/features/auth/RequireAdmin")).RequireAdmin,
            }),
            children: [placeholder("users", "nav.admin")],
          },
          ...(import.meta.env.DEV
            ? [
                {
                  path: "_ui",
                  handle: page("nav.uiKit"),
                  lazy: async () => ({
                    Component: (await import("@/features/ui-kit/UiKitPage")).UiKitPage,
                  }),
                },
              ]
            : []),
        ],
      },
    ],
  },
  {
    path: "*",
    lazy: async () => ({
      Component: (await import("@/features/not-found/NotFoundPage")).NotFoundPage,
    }),
  },
];
