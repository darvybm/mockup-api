import type { ComponentType, SVGProps } from "react";

import {
  NavAccount,
  NavAdmin,
  NavConsole,
  NavDocs,
  NavEndpoints,
  NavInspector,
  NavOverview,
  NavProjects,
  NavResources,
  NavSettings,
  NavScenarios,
  NavSnapshots,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";

type NavKey =
  | "nav.projects"
  | "nav.account"
  | "nav.admin"
  | "nav.overview"
  | "nav.resources"
  | "nav.endpoints"
  | "nav.console"
  | "nav.inspector"
  | "nav.snapshots"
  | "nav.streams"
  | "nav.webhooks"
  | "nav.scenarios"
  | "nav.docs"
  | "nav.settings";

export interface NavItem {
  labelKey: NavKey;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Path relative to the console root (`/app`) or to the current project. */
  to: string;
  /** Matches only this exact path, not its children (used by the project overview). */
  end?: boolean;
  adminOnly?: boolean;
  /** The server does not offer this feature yet; the screen shows its design with sample data. */
  upcoming?: boolean;
}

export const GLOBAL_NAV: NavItem[] = [
  // Exact match: inside a project, the project section highlights instead.
  { labelKey: "nav.projects", icon: NavProjects, to: "projects", end: true },
  { labelKey: "nav.admin", icon: NavAdmin, to: "admin/users", adminOnly: true },
  { labelKey: "nav.account", icon: NavAccount, to: "account" },
];

export const PROJECT_NAV: NavItem[] = [
  { labelKey: "nav.overview", icon: NavOverview, to: "", end: true },
  { labelKey: "nav.resources", icon: NavResources, to: "resources", upcoming: true },
  { labelKey: "nav.endpoints", icon: NavEndpoints, to: "endpoints" },
  { labelKey: "nav.streams", icon: NavStreams, to: "streams", upcoming: true },
  { labelKey: "nav.webhooks", icon: NavWebhooks, to: "webhooks", upcoming: true },
  { labelKey: "nav.scenarios", icon: NavScenarios, to: "scenarios", upcoming: true },
  { labelKey: "nav.console", icon: NavConsole, to: "console", upcoming: true },
  { labelKey: "nav.inspector", icon: NavInspector, to: "inspector", upcoming: true },
  { labelKey: "nav.snapshots", icon: NavSnapshots, to: "snapshots", upcoming: true },
  { labelKey: "nav.docs", icon: NavDocs, to: "docs", upcoming: true },
  { labelKey: "nav.settings", icon: NavSettings, to: "settings" },
];

export interface NavGroup {
  labelKey: "nav.groups.build" | "nav.groups.observe" | "nav.groups.project";
  items: NavItem[];
}

const byKey = (keys: NavKey[]) =>
  PROJECT_NAV.filter((item) => keys.includes(item.labelKey)).toSorted(
    (a, b) => keys.indexOf(a.labelKey) - keys.indexOf(b.labelKey),
  );

/** The project sections, grouped by what they are for. */
export const PROJECT_GROUPS: NavGroup[] = [
  {
    labelKey: "nav.groups.build",
    // Resources are the data; endpoints, streams and webhooks deliver it (asked for, pushed, or
    // sent to a URL); scenarios shape how all of them behave.
    items: byKey([
      "nav.overview",
      "nav.resources",
      "nav.endpoints",
      "nav.streams",
      "nav.webhooks",
      "nav.scenarios",
    ]),
  },
  {
    labelKey: "nav.groups.observe",
    items: byKey(["nav.console", "nav.inspector", "nav.snapshots"]),
  },
  { labelKey: "nav.groups.project", items: byKey(["nav.docs", "nav.settings"]) },
];

/** Route handle that names a page; the top bar uses it for the breadcrumbs. */
export interface PageHandle {
  titleKey: NavKey | "nav.newResource" | "nav.newEndpoint" | "nav.uiKit";
}

export function isPageHandle(handle: unknown): handle is PageHandle {
  return typeof handle === "object" && handle !== null && "titleKey" in handle;
}
