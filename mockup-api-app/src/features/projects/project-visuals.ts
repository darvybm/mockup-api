import type { ComponentType, SVGProps } from "react";

import {
  ProjectIconCart,
  ProjectIconChat,
  ProjectIconCode,
  ProjectIconContent,
  ProjectIconEducation,
  ProjectIconEvents,
  ProjectIconFitness,
  ProjectIconFolder,
  ProjectIconGames,
  ProjectIconHealth,
  ProjectIconLogistics,
  ProjectIconMobile,
  ProjectIconPayments,
  ProjectIconPeople,
  ProjectIconPlaces,
  ProjectIconStore,
} from "@/components/icons";

/** Colors a project can take (the server's palette); the user picks one, or it is derived from the name. */
export const PROJECT_COLORS = [
  "ORANGE",
  "AMBER",
  "LIME",
  "GREEN",
  "TEAL",
  "SKY",
  "BLUE",
  "INDIGO",
  "PURPLE",
  "PINK",
  "RED",
  "SLATE",
] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

export function isProjectColor(value: unknown): value is ProjectColor {
  return PROJECT_COLORS.some((color) => color === value);
}

const TINTS: Record<ProjectColor, { folder: string; solid: string; text: string }> = {
  ORANGE: { folder: "bg-brand/25", solid: "bg-brand", text: "text-brand-text" },
  GREEN: { folder: "bg-method-get/25", solid: "bg-method-get", text: "text-method-get" },
  BLUE: { folder: "bg-method-post/25", solid: "bg-method-post", text: "text-method-post" },
  PURPLE: { folder: "bg-method-patch/25", solid: "bg-method-patch", text: "text-method-patch" },
  AMBER: { folder: "bg-method-put/30", solid: "bg-method-put", text: "text-method-put" },
  RED: { folder: "bg-method-delete/25", solid: "bg-method-delete", text: "text-method-delete" },
  LIME: {
    folder: "bg-lime-500/25",
    solid: "bg-lime-500",
    text: "text-lime-700 dark:text-lime-300",
  },
  TEAL: {
    folder: "bg-teal-500/25",
    solid: "bg-teal-500",
    text: "text-teal-700 dark:text-teal-300",
  },
  SKY: { folder: "bg-sky-500/25", solid: "bg-sky-500", text: "text-sky-700 dark:text-sky-300" },
  INDIGO: {
    folder: "bg-indigo-500/25",
    solid: "bg-indigo-500",
    text: "text-indigo-700 dark:text-indigo-300",
  },
  PINK: {
    folder: "bg-pink-500/25",
    solid: "bg-pink-500",
    text: "text-pink-700 dark:text-pink-300",
  },
  SLATE: {
    folder: "bg-slate-500/25",
    solid: "bg-slate-500",
    text: "text-slate-700 dark:text-slate-300",
  },
};

export type Tint = (typeof TINTS)[ProjectColor];

/** The color a project gets when none was picked, stable for the same name. */
export function colorFromName(name: string): ProjectColor {
  let hash = 0;
  for (const char of name) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return PROJECT_COLORS[Math.abs(hash) % PROJECT_COLORS.length] ?? "ORANGE";
}

/** The folder colors of a project: its chosen color, or the one derived from its name. */
export function tintFor(project: { name: string; color?: string | null | undefined }): Tint {
  return TINTS[isProjectColor(project.color) ? project.color : colorFromName(project.name)];
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/);
  const letters =
    words.length > 1 ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}` : name.slice(0, 2);
  return letters.toUpperCase();
}

export const METHOD_TEXT: Record<string, string> = {
  GET: "text-method-get",
  POST: "text-method-post",
  PUT: "text-method-put",
  PATCH: "text-method-patch",
  DELETE: "text-method-delete",
};

type IconComponent = ComponentType<SVGProps<SVGSVGElement>>;

/** Icons a project can carry on its folder tab; "folder" is the default. */
export const PROJECT_ICON_KEYS = [
  "folder",
  "store",
  "cart",
  "payments",
  "health",
  "fitness",
  "content",
  "logistics",
  "education",
  "people",
  "chat",
  "places",
  "events",
  "games",
  "mobile",
  "code",
] as const;

export type ProjectIconKey = (typeof PROJECT_ICON_KEYS)[number];

export const PROJECT_ICONS: Record<ProjectIconKey, IconComponent> = {
  folder: ProjectIconFolder,
  store: ProjectIconStore,
  cart: ProjectIconCart,
  payments: ProjectIconPayments,
  health: ProjectIconHealth,
  fitness: ProjectIconFitness,
  content: ProjectIconContent,
  logistics: ProjectIconLogistics,
  education: ProjectIconEducation,
  people: ProjectIconPeople,
  chat: ProjectIconChat,
  places: ProjectIconPlaces,
  events: ProjectIconEvents,
  games: ProjectIconGames,
  mobile: ProjectIconMobile,
  code: ProjectIconCode,
};

export function isProjectIcon(value: unknown): value is ProjectIconKey {
  return PROJECT_ICON_KEYS.some((key) => key === value);
}

/** The icon key of a project's folder tab: the one picked, or the plain folder. */
export function iconKeyFor(project: { icon?: string | null | undefined }): ProjectIconKey {
  return isProjectIcon(project.icon) ? project.icon : "folder";
}
