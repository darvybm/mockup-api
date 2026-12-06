import { Navigate, type RouteObject } from "react-router";

import { LoginPage } from "@/features/auth/LoginPage";
import { RequireAuth } from "@/features/auth/RequireAuth";
import { LandingPage } from "@/features/landing/LandingPage";
import { NotFoundPage } from "@/features/not-found/NotFoundPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";

/**
 * Public pages live at the root; the console lives under `/app` and requires a session.
 * The paths `/api`, `/m` and the API docs belong to the server and never reach the app.
 */
export const routes: RouteObject[] = [
  { path: "/", element: <LandingPage /> },
  { path: "/login", element: <LoginPage /> },
  {
    path: "/app",
    element: <RequireAuth />,
    children: [
      { index: true, element: <Navigate to="projects" replace /> },
      { path: "projects", element: <ProjectsPage /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
];
