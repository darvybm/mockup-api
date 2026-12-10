import { twMerge } from "tailwind-merge";

/**
 * Joins class names, skipping falsy values, and resolves Tailwind conflicts so the last class
 * wins: `cn("h-10 w-full", isWide && "w-44")` gives `"h-10 w-44"`. This is what lets a caller
 * adjust a component's base classes through `className`.
 */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return twMerge(classes.filter(Boolean).join(" "));
}
