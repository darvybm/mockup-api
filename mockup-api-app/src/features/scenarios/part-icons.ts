import type { ComponentType, SVGProps } from "react";

import {
  IconLock,
  IconNetwork,
  NavEndpoints,
  NavResources,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";

import type { PartKey } from "./scenario-parts";

/** One icon per part of a scenario, the same one its module has in the sidebar. */
export const PART_ICONS: Record<PartKey, ComponentType<SVGProps<SVGSVGElement>>> = {
  data: NavResources,
  network: IconNetwork,
  auth: IconLock,
  endpoints: NavEndpoints,
  streams: NavStreams,
  webhooks: NavWebhooks,
};
