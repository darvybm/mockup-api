import { cn } from "@/lib/cn";

import { iconKeyFor, PROJECT_ICONS, tintFor } from "./project-visuals";

/** A small folder tab with the project's color and icon, for menus and compact places. */
export function ProjectBadge({
  project,
  size = "md",
  className,
}: {
  project: { name: string; color?: string | null; icon?: string | null };
  /** "sm" for menu items, "md" for the sidebar. */
  size?: "sm" | "md";
  className?: string;
}) {
  const tint = tintFor(project);
  const Icon = PROJECT_ICONS[iconKeyFor(project)];
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center",
        size === "sm"
          ? "size-5 rounded-t-[6px] rounded-b-[3px]"
          : "size-7 rounded-t-[8px] rounded-b-[4px]",
        tint.folder,
        tint.text,
        className,
      )}
    >
      <Icon className={size === "sm" ? "size-3" : "size-4"} />
    </span>
  );
}
