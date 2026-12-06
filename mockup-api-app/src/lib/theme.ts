import { useSyncExternalStore } from "react";

/** `system` follows the operating system; the others force a color scheme. */
export type Theme = "light" | "dark" | "system";

/** Theme used until the visitor picks one. */
const DEFAULT_THEME: Theme = "light";

const STORAGE_KEY = "mockupapi:theme";
const listeners = new Set<() => void>();

function readTheme(): Theme {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
  return saved === "light" || saved === "dark" || saved === "system" ? saved : DEFAULT_THEME;
}

/** The theme tokens react to `data-theme` on the root element (see styles/theme.css). */
function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = theme;
  }
}

export function initTheme(): void {
  apply(readTheme());
}

export function setTheme(theme: Theme): void {
  globalThis.localStorage?.setItem(STORAGE_KEY, theme);
  apply(theme);
  listeners.forEach((listener) => listener());
}

/** The color scheme actually shown, resolving `system` through the OS preference. */
export function resolvedScheme(theme: Theme): "light" | "dark" {
  if (theme !== "system") {
    return theme;
  }
  return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme(): [Theme, (theme: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);
  return [theme, setTheme];
}
