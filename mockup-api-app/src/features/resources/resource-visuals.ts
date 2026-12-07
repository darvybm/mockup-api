import { ICON_KEYS, ICONS, isIconKey, type IconKey } from "@/components/icons/catalog";

/** Icons a resource can carry: the whole catalog; "database" is the default. */
export const RESOURCE_ICON_KEYS = ICON_KEYS;

/** The icons shown first, for a quick pick. */
export const COMMON_RESOURCE_ICONS: readonly ResourceIconKey[] = [
  "database",
  "people",
  "cart",
  "content",
  "events",
];

export type ResourceIconKey = IconKey;

export const RESOURCE_ICONS = ICONS;

/** The icon of a resource: the one picked, or the database. */
export const resourceIconKeyFor = (resource: { icon: string | null }): ResourceIconKey =>
  isIconKey(resource.icon) ? resource.icon : "database";
