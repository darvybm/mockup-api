import type { ComponentType, SVGProps } from "react";
import PresetBlank from "~icons/solar/pen-new-square-linear";
import PresetBulk from "~icons/solar/layers-minimalistic-linear";
import PresetExpired from "~icons/solar/shield-warning-linear";
import PresetFlaky from "~icons/solar/cloud-bolt-linear";
import PresetLoggedOut from "~icons/solar/user-block-rounded-linear";
import PresetNewUser from "~icons/solar/user-plus-rounded-linear";
import PresetOffline from "~icons/solar/plug-circle-linear";
import PresetRateLimited from "~icons/solar/hourglass-linear";
import PresetSale from "~icons/solar/sale-linear";
import PresetServerDown from "~icons/solar/server-square-linear";
import PresetSlow from "~icons/solar/speedometer-low-linear";
import PresetSparse from "~icons/solar/eraser-linear";

import type { ScenarioPreset } from "./api";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;

/** What each ready-made scenario looks like in the picker; null is starting from nothing. */
export const PRESET_ICONS: Record<ScenarioPreset, Icon> & { blank: Icon } = {
  blank: PresetBlank,
  NEW_USER: PresetNewUser,
  BULK_DATA: PresetBulk,
  SPARSE_DATA: PresetSparse,
  SLOW_NETWORK: PresetSlow,
  FLAKY_SERVER: PresetFlaky,
  SERVER_DOWN: PresetServerDown,
  OFFLINE: PresetOffline,
  RATE_LIMITED: PresetRateLimited,
  LOGGED_OUT: PresetLoggedOut,
  EXPIRED_TOKEN: PresetExpired,
  SALE_DAY: PresetSale,
};

/** One tint per group, so the picker reads by kind at a glance. */
export const GROUP_TINTS = {
  blank: "bg-subtle text-fg-muted",
  data: "bg-method-get/12 text-method-get",
  network: "bg-warning/12 text-warning",
  access: "bg-method-post/12 text-method-post",
  mixed: "bg-brand/12 text-brand-text",
} as const;
