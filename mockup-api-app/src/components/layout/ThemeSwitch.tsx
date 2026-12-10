import { useId } from "react";
import { useTranslation } from "react-i18next";

import { IconMoon, IconSun, IconSystemTheme } from "@/components/icons";
import { cn } from "@/lib/cn";
import { useTheme, type Theme } from "@/lib/theme";

const OPTIONS = [
  { value: "light", icon: IconSun, labelKey: "theme.light" },
  { value: "dark", icon: IconMoon, labelKey: "theme.dark" },
  { value: "system", icon: IconSystemTheme, labelKey: "theme.system" },
] as const satisfies ReadonlyArray<{ value: Theme; icon: unknown; labelKey: string }>;

/** Three-way segmented control (native radio buttons): light, dark, or follow the system. */
export function ThemeSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [theme, setTheme] = useTheme();
  const name = useId();

  return (
    <fieldset
      className={cn("inline-flex rounded-lg border border-line bg-canvas p-0.5", className)}
    >
      <legend className="sr-only">{t("theme.label")}</legend>
      {OPTIONS.map(({ value, icon: Icon, labelKey }) => (
        <label
          key={value}
          title={t(labelKey)}
          className={cn(
            "grid size-7 cursor-pointer place-items-center rounded-md text-fg-subtle transition-colors hover:text-fg",
            "has-focus-visible:outline-2 has-focus-visible:outline-brand",
            theme === value && "bg-surface text-fg shadow-card",
          )}
        >
          <input
            type="radio"
            name={name}
            value={value}
            checked={theme === value}
            onChange={() => setTheme(value)}
            className="sr-only"
          />
          <Icon className="size-4" aria-hidden />
          <span className="sr-only">{t(labelKey)}</span>
        </label>
      ))}
    </fieldset>
  );
}
