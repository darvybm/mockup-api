import { useTranslation } from "react-i18next";

import { IconMoon, IconSun } from "@/components/icons";
import { cn } from "@/lib/cn";
import { resolvedScheme, useTheme } from "@/lib/theme";

/** Light by default; switches to dark and back. The sun and moon swap with a turn. */
export function ThemeToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [theme, setTheme] = useTheme();
  const dark = resolvedScheme(theme) === "dark";
  const label = dark ? t("landing.themeToLight") : t("landing.themeToDark");
  const icon =
    "absolute size-[18px] transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]";

  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn(
        "relative grid size-9 place-items-center rounded-full text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
        className,
      )}
    >
      <IconSun
        aria-hidden
        className={cn(
          icon,
          dark ? "scale-100 rotate-0 opacity-100" : "scale-50 -rotate-90 opacity-0",
        )}
      />
      <IconMoon
        aria-hidden
        className={cn(
          icon,
          dark ? "scale-50 rotate-90 opacity-0" : "scale-100 rotate-0 opacity-100",
        )}
      />
    </button>
  );
}
