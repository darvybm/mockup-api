import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, TabBehavior } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { toast } from "@/components/ui/toast";
import {
  useUpdateProjectSettings,
  type Project,
  type ProjectSettingsRequest,
} from "@/features/projects/api";
import { InDevelopment } from "@/features/landing/InDevelopment";
import { cn } from "@/lib/cn";

import { MAX_DEFAULT_DELAY_MS } from "./settings-rules";
import { SettingRow, SettingsSection } from "./SettingsSection";

type Settings = Project["settings"];
type ErrorFormat = Settings["errorFormat"];

const ERROR_FORMATS: readonly ErrorFormat[] = ["PROBLEM_DETAILS", "SIMPLE"];

/** What a 404 looks like in each format, as the mock would send it. */
const ERROR_SAMPLES: Record<ErrorFormat, string> = {
  PROBLEM_DETAILS: JSON.stringify(
    { type: "about:blank", title: "Not Found", status: 404, detail: "…", instance: "/users/42" },
    null,
    2,
  ),
  SIMPLE: JSON.stringify({ status: 404, error: "Not Found", message: "…" }, null, 2),
};

type ResponsesDraft = Pick<
  Settings,
  "errorFormat" | "defaultDelayMs" | "namingConvention" | "paginationStyle" | "responseEnvelope"
>;

const draftOf = (settings: Settings): ResponsesDraft => ({
  errorFormat: settings.errorFormat,
  defaultDelayMs: settings.defaultDelayMs,
  namingConvention: settings.namingConvention,
  paginationStyle: settings.paginationStyle,
  responseEnvelope: settings.responseEnvelope,
});

/**
 * How the mock answers by default: the shape of its errors and the latency of responses that do
 * not set their own. The list options only apply to resources, which are still being built.
 */
export function ResponsesSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const save = useUpdateProjectSettings(project.id);
  const saved = project.settings;
  const [draft, setDraft] = useState(() => draftOf(saved));
  const set = (patch: Partial<ResponsesDraft>) => setDraft((current) => ({ ...current, ...patch }));

  const initial = draftOf(saved);
  // The keys of the draft itself.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const dirty = (Object.keys(initial) as (keyof ResponsesDraft)[]).some(
    (key) => draft[key] !== initial[key],
  );
  const delayValid =
    Number.isInteger(draft.defaultDelayMs) &&
    draft.defaultDelayMs >= 0 &&
    draft.defaultDelayMs <= MAX_DEFAULT_DELAY_MS;

  const onSave = () => {
    const body: ProjectSettingsRequest = { ...saved, ...draft };
    save.mutate(body, {
      onSuccess: (updated) => {
        setDraft(draftOf(updated.settings));
        toast.success(t("settings.responses.saved"));
      },
    });
  };

  return (
    <SettingsSection
      id="responses"
      icon={TabBehavior}
      title={t("settings.sections.responses")}
      dirty={dirty}
      saving={save.isPending}
      canSave={delayValid}
      onSave={onSave}
      onDiscard={() => setDraft(draftOf(saved))}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-1.5">
            <h3 className="text-sm font-medium">{t("settings.responses.errorFormat")}</h3>
            <HelpHint label={t("settings.responses.errorFormat")}>
              {t("settings.responses.errorFormatHelp")}
            </HelpHint>
          </div>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="sr-only">{t("settings.responses.errorFormat")}</legend>
            {ERROR_FORMATS.map((format) => {
              const selected = draft.errorFormat === format;
              return (
                <label
                  key={format}
                  className={cn(
                    "relative flex cursor-pointer flex-col gap-2.5 rounded-xl border p-3.5 transition-colors",
                    "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                    selected
                      ? "border-brand bg-brand-soft/40"
                      : "border-line hover:border-line-strong hover:bg-subtle/50",
                  )}
                >
                  <input
                    type="radio"
                    name="error-format"
                    checked={selected}
                    onChange={() => set({ errorFormat: format })}
                    className="sr-only"
                  />
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {t(`settings.responses.formats.${format}`)}
                    </span>
                    {selected && <IconCheck className="size-4 text-brand" aria-hidden />}
                  </span>
                  <pre className="overflow-hidden rounded-lg bg-subtle/60 px-3 py-2 font-mono text-[10.5px] leading-[1.55] text-fg-subtle">
                    {ERROR_SAMPLES[format]}
                  </pre>
                </label>
              );
            })}
          </fieldset>
        </div>

        <SettingRow
          label={t("settings.responses.defaultDelay")}
          htmlFor="default-delay"
          hint={
            <HelpHint label={t("settings.responses.defaultDelay")}>
              {t("settings.responses.defaultDelayHelp")}
            </HelpHint>
          }
        >
          <div className="relative">
            <Input
              id="default-delay"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_DEFAULT_DELAY_MS}
              step={50}
              value={Number.isNaN(draft.defaultDelayMs) ? "" : draft.defaultDelayMs}
              onChange={(event) => set({ defaultDelayMs: event.target.valueAsNumber })}
              aria-invalid={!delayValid}
              className="pr-10 tabular-nums"
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-fg-subtle">
              ms
            </span>
          </div>
          {!delayValid && (
            <p className="mt-1.5 text-xs text-danger">
              {t("settings.responses.delayRange", { max: MAX_DEFAULT_DELAY_MS })}
            </p>
          )}
        </SettingRow>

        <div className="flex flex-col gap-4 border-t border-line pt-5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">{t("settings.responses.lists")}</h3>
            <HelpHint label={t("settings.responses.lists")}>
              {t("settings.responses.listsHelp")}
            </HelpHint>
            <span className="ml-auto">
              <InDevelopment />
            </span>
          </div>
          <SettingRow label={t("settings.responses.naming")} htmlFor="naming">
            <Select
              id="naming"
              value={draft.namingConvention}
              onValueChange={(namingConvention) => set({ namingConvention })}
              options={[
                { value: "CAMEL_CASE", label: "camelCase" },
                { value: "SNAKE_CASE", label: "snake_case" },
              ]}
            />
          </SettingRow>
          <SettingRow label={t("settings.responses.pagination")} htmlFor="pagination">
            <Select
              id="pagination"
              value={draft.paginationStyle}
              onValueChange={(paginationStyle) => set({ paginationStyle })}
              options={(["PAGE", "OFFSET", "CURSOR"] as const).map((value) => ({
                value,
                label: t(`settings.responses.paginations.${value}`),
              }))}
            />
          </SettingRow>
          <SettingRow label={t("settings.responses.envelope")} htmlFor="envelope">
            <Select
              id="envelope"
              value={draft.responseEnvelope}
              onValueChange={(responseEnvelope) => set({ responseEnvelope })}
              options={(["NONE", "DATA_META"] as const).map((value) => ({
                value,
                label: t(`settings.responses.envelopes.${value}`),
              }))}
            />
          </SettingRow>
        </div>
      </div>
    </SettingsSection>
  );
}
