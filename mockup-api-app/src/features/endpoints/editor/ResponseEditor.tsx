import { useState } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import {
  IconChevronLeft,
  TabBehavior,
  TabBody,
  TabHeaders,
  TabRules,
  IconChevronRight,
  IconDelete,
  IconDuplicate,
  IconWarning,
} from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";
import { cn } from "@/lib/cn";

import { BehaviorSection } from "./BehaviorSection";
import { BodySection } from "./BodySection";
import { CONTENT_TYPES, STATUS_CODES } from "./constants";
import { unreachableResponses, type EndpointFormValues } from "./endpoint-form";
import { HeadersSection } from "./HeadersSection";
import { RulesSection } from "./RulesSection";

const TABS = ["body", "headers", "behavior"] as const;
type Tab = (typeof TABS)[number];

const TAB_ICONS: Record<Tab, typeof TabBody> = {
  body: TabBody,
  headers: TabHeaders,
  behavior: TabBehavior,
};

const ACTION =
  "grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-30";

/**
 * The selected response, full width: its identity on top, then when it is sent (its rules, which
 * the engine checks first), then what it sends (body, headers and behavior) as tabs.
 */
export function ResponseEditor({
  index,
  priority,
  conditionalCount,
  onRemove,
  onMove,
  onDuplicate,
  errorOf,
}: {
  index: number;
  /** Position among the conditional responses (1 = checked first). */
  priority: number;
  conditionalCount: number;
  onRemove: () => void;
  onMove: (to: number) => void;
  onDuplicate: () => void;
  errorOf: (path: string) => string | undefined;
}) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();
  const all = useWatch({ control, name: "responses" });
  const response = all[index];
  const isDefault = response?.defaultResponse ?? true;
  const [tab, setTab] = useState<Tab>("body");
  if (!response) return null;

  const hiddenBehind = unreachableResponses(all).get(index);
  const statusOptions = STATUS_CODES.some(([code]) => code === response.statusCode)
    ? STATUS_CODES
    : [[response.statusCode, ""] as const, ...STATUS_CODES];
  const contentTypes = CONTENT_TYPES.some((type) => type === response.contentType)
    ? CONTENT_TYPES
    : [response.contentType, ...CONTENT_TYPES];
  const tabError: Record<Tab, boolean> = {
    body: Boolean(errorOf(`responses.${index}.body`)),
    headers: false,
    behavior: Boolean(errorOf(`responses.${index}.delayMinMs`)),
  };
  const tabCount: Partial<Record<Tab, number>> = { headers: response.headers.length };

  return (
    <div className="flex flex-col gap-4">
      {/* Identity of the response. */}
      <div className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1.5">
            <span className="text-xs font-medium text-fg-muted">{t("editor.responseName")}</span>
            <input
              {...register(`responses.${index}.name`)}
              placeholder={t("editor.responseNamePlaceholder")}
              autoComplete="off"
              className={cn(
                "h-10 rounded-xl border bg-surface px-3 text-[15px] font-medium outline-none focus:border-brand",
                errorOf(`responses.${index}.name`) ? "border-danger" : "border-line",
              )}
            />
          </label>
          <label className="flex w-52 flex-col gap-1.5">
            <span className="text-xs font-medium text-fg-muted">{t("editor.status")}</span>
            <Controller
              control={control}
              name={`responses.${index}.statusCode`}
              render={({ field }) => (
                <Select
                  aria-label={t("editor.status")}
                  value={String(field.value)}
                  onValueChange={(value) => field.onChange(Number(value))}
                  options={statusOptions.map(([code, reason]) => ({
                    value: String(code),
                    label: `${code} ${reason}`.trim(),
                  }))}
                  className="rounded-xl font-mono"
                />
              )}
            />
          </label>
          <label className="flex w-56 flex-col gap-1.5">
            <span className="text-xs font-medium text-fg-muted">{t("editor.contentType")}</span>
            <Controller
              control={control}
              name={`responses.${index}.contentType`}
              render={({ field }) => (
                <Select
                  aria-label={t("editor.contentType")}
                  value={field.value}
                  onValueChange={field.onChange}
                  options={contentTypes.map((type) => ({ value: type, label: type }))}
                  className="rounded-xl font-mono"
                />
              )}
            />
          </label>
          <div className="flex items-center gap-1">
            {!isDefault && (
              <>
                <button
                  type="button"
                  onClick={() => onMove(index - 1)}
                  disabled={index <= 1}
                  aria-label={t("editor.moveUp")}
                  title={t("editor.moveUp")}
                  className={ACTION}
                >
                  <IconChevronLeft className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(index + 1)}
                  disabled={index >= all.length - 1}
                  aria-label={t("editor.moveDown")}
                  title={t("editor.moveDown")}
                  className={ACTION}
                >
                  <IconChevronRight className="size-4" aria-hidden />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onDuplicate}
              aria-label={t("editor.duplicateResponse")}
              title={t("editor.duplicateResponse")}
              className={ACTION}
            >
              <IconDuplicate className="size-4" aria-hidden />
            </button>
            {!isDefault && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={t("editor.removeResponse")}
                title={t("editor.removeResponse")}
                className="grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
              >
                <IconDelete className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>

        {hiddenBehind !== undefined && (
          <p className="flex items-center gap-2 text-sm text-warning">
            <IconWarning className="size-4 shrink-0" aria-hidden />
            {t("editor.unreachable", { index: hiddenBehind })}
          </p>
        )}
      </div>

      {/* The rules: when this response is sent, which everything below depends on. */}
      <section
        aria-labelledby={`sent-when-${index}`}
        className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card"
      >
        <div className="flex flex-wrap items-center gap-2">
          <TabRules className="size-[18px] shrink-0 text-fg-muted" aria-hidden />
          <h3 id={`sent-when-${index}`} className="text-sm font-semibold">
            {t("editor.rules.title")}
          </h3>
          <span className="text-sm text-fg-muted">{t("editor.rules.subtitle")}</span>
          <HelpHint label={t("editor.howChosenLabel")}>{t("editor.howChosen")}</HelpHint>
          {!isDefault && (
            <span className="ml-auto rounded-full border border-line bg-surface px-2.5 py-0.5 text-xs font-medium text-fg-muted tabular-nums">
              {t("editor.rules.priority", { priority, total: conditionalCount })}
            </span>
          )}
        </div>
        {isDefault ? (
          <p className="text-sm text-fg-muted">{t("editor.sentWhenDefault")}</p>
        ) : (
          <RulesSection index={index} errorOf={errorOf} />
        )}
      </section>

      {/* What it sends. */}
      <div className="overflow-hidden rounded-2xl bg-surface shadow-card">
        <div role="tablist" className="flex gap-1 border-b border-line px-3">
          {TABS.map((option) => {
            const TabIcon = TAB_ICONS[option];
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={tab === option}
                onClick={() => setTab(option)}
                className={cn(
                  "relative flex h-11 items-center gap-2 px-3 text-sm transition-colors",
                  tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
                )}
              >
                <TabIcon
                  className={cn(
                    "size-[18px] shrink-0 transition-colors",
                    tab === option ? "text-brand" : "text-fg-subtle",
                  )}
                  aria-hidden
                />
                {t(`editor.tabs.${option}`)}
                {tabCount[option] !== undefined && (
                  <span className="rounded-md bg-subtle px-1.5 text-xs text-fg-muted tabular-nums">
                    {tabCount[option]}
                  </span>
                )}
                {tabError[option] && (
                  <span className="size-1.5 rounded-full bg-danger" aria-hidden />
                )}
                {tab === option && (
                  <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" />
                )}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {tab === "body" && (
            <BodySection index={index} error={errorOf(`responses.${index}.body`)} />
          )}
          {tab === "headers" && <HeadersSection index={index} />}
          {tab === "behavior" && (
            <BehaviorSection index={index} error={errorOf(`responses.${index}.delayMinMs`)} />
          )}
        </div>
      </div>
    </div>
  );
}
