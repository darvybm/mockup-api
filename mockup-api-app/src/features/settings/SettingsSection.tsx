import type { ComponentType, ReactNode, SVGProps } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/Button";
import { HelpHint } from "@/components/ui/HelpHint";
import { cn } from "@/lib/cn";

/**
 * One card of the settings page. The id is the anchor the side index jumps to; `onSave` shows a
 * footer with discard and save while the card has unsaved changes.
 */
export function SettingsSection({
  id,
  icon: Icon,
  title,
  help,
  aside,
  tone = "default",
  dirty = false,
  saving = false,
  canSave = true,
  onSave,
  onDiscard,
  children,
}: {
  id: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  /** Short explanation behind a "?" next to the title. */
  help?: ReactNode;
  /** Shown at the right of the title, such as an edit button. */
  aside?: ReactNode;
  tone?: "default" | "danger";
  dirty?: boolean;
  saving?: boolean;
  canSave?: boolean;
  onSave?: () => void;
  onDiscard?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn(
        "scroll-mt-20 rounded-2xl border bg-surface shadow-card",
        tone === "danger" ? "border-danger/35" : "border-line",
      )}
    >
      <header className="flex items-center justify-between gap-3 px-6 pt-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon
            aria-hidden
            className={cn("size-5 shrink-0", tone === "danger" ? "text-danger" : "text-fg-muted")}
          />
          <h2 id={`${id}-title`} className="text-[15px] font-semibold">
            {title}
          </h2>
          {help && <HelpHint label={t("settings.helpFor", { section: title })}>{help}</HelpHint>}
        </div>
        {aside}
      </header>
      <div className="px-6 pt-4 pb-6">{children}</div>
      {onSave && dirty && (
        <footer className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-line bg-subtle/50 px-6 py-3">
          <span className="mr-auto text-xs text-fg-subtle">{t("settings.unsaved")}</span>
          <Button variant="ghost" size="sm" onClick={onDiscard} disabled={saving}>
            {t("editor.discard")}
          </Button>
          <Button size="sm" onClick={onSave} disabled={saving || !canSave}>
            {saving ? t("editor.saving") : t("editor.save")}
          </Button>
        </footer>
      )}
    </section>
  );
}

/** A labelled row of a section: label and hint on the left, the control on the right. */
export function SettingRow({
  label,
  htmlFor,
  hint,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
          {label}
        </label>
        {hint}
      </div>
      <div className="shrink-0 sm:w-72">{children}</div>
    </div>
  );
}
