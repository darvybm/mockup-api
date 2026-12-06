/** Joins class names, skipping falsy values: `cn("px-2", isActive && "bg-brand")`. */
export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
