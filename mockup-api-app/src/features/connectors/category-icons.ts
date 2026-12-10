import type { ComponentType, SVGProps } from "react";
import CategoryAnalytics from "~icons/solar/chart-2-linear";
import CategoryCloud from "~icons/solar/cloud-linear";
import CategoryDatabases from "~icons/solar/database-linear";
import CategoryGeneric from "~icons/solar/global-linear";
import CategoryMessaging from "~icons/solar/chat-round-line-linear";
import CategoryObservability from "~icons/solar/monitor-linear";
import CategoryQueues from "~icons/solar/layers-minimalistic-linear";
import CategoryRealtime from "~icons/solar/bolt-linear";

import type { ConnectorCategory } from "./catalog";

/** The icon of each category, for services without a logo of their own. */
export const CATEGORY_ICONS: Record<ConnectorCategory, ComponentType<SVGProps<SVGSVGElement>>> = {
  queues: CategoryQueues,
  aws: CategoryCloud,
  google: CategoryCloud,
  azure: CategoryCloud,
  analytics: CategoryAnalytics,
  observability: CategoryObservability,
  realtime: CategoryRealtime,
  databases: CategoryDatabases,
  messaging: CategoryMessaging,
  generic: CategoryGeneric,
};
