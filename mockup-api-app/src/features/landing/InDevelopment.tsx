import { useTranslation } from "react-i18next";

/**
 * Discreet marker for features that are designed but not implemented yet, so whoever looks at
 * this page (or an old commit of it) can tell what already worked at that point.
 */
export function InDevelopment() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1.5 align-middle font-mono text-[10px] font-normal tracking-[0.08em] whitespace-nowrap text-fg-subtle uppercase">
      <span aria-hidden className="size-1.5 rounded-full border border-current" />
      {t("landing.inDevelopment")}
    </span>
  );
}
