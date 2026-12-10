import { useEffect, useState, type ComponentType, type SVGProps } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/cn";

export interface IndexEntry {
  id: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  tone?: "default" | "danger";
}

/** The section in view: the last one whose top has passed the line under the sticky bars. */
function useSectionInView(entries: readonly IndexEntry[], line: number): string | undefined {
  const [current, setCurrent] = useState(entries[0]?.id);
  const ids = entries.map((entry) => entry.id).join();
  useEffect(() => {
    const list = ids.split(",");
    const update = () => {
      let next = list[0];
      for (const id of list) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= line) next = id;
      }
      // At the bottom of the page the last sections cannot reach the line; take the last one.
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      setCurrent(atBottom ? list.at(-1) : next);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids, line]);
  return current;
}

/**
 * The side index of a settings page: a link per section, the one in view marked. `line` is how far
 * from the top a section counts as reached, below the page's sticky bars.
 */
export function SettingsIndex({
  entries,
  line = 160,
  className,
}: {
  entries: readonly IndexEntry[];
  line?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const current = useSectionInView(entries, line);
  return (
    <nav aria-label={t("settings.index")} className={cn("sticky hidden lg:block", className)}>
      <ul className="flex flex-col gap-0.5 border-l border-line">
        {entries.map(({ id, label, icon: Icon, tone }) => {
          const active = id === current;
          const danger = tone === "danger";
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active ? "location" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
                  history.replaceState(null, "", `${location.search}#${id}`);
                }}
                className={cn(
                  "-ml-px flex h-9 items-center gap-2.5 border-l-2 pl-4 text-sm transition-colors",
                  active
                    ? "border-brand font-medium text-fg"
                    : "border-transparent text-fg-muted hover:border-line-strong hover:text-fg",
                  danger && !active && "text-danger/80 hover:text-danger",
                  danger && active && "border-danger text-danger",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden />
                {label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
