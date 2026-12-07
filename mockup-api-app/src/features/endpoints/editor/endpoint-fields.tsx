import { useTranslation } from "react-i18next";

import { Select } from "@/components/ui/Select";

export type ProjectAuthType = "NONE" | "API_KEY" | "BEARER" | "BASIC";
export type AuthMode = "INHERIT" | "NONE" | "CUSTOM";

const EXPIRY_PRESETS = ["none", "1h", "1d", "7d", "30d", "custom"] as const;
type ExpiryPreset = (typeof EXPIRY_PRESETS)[number];
const PRESET_HOURS: Partial<Record<ExpiryPreset, number>> = {
  "1h": 1,
  "1d": 24,
  "7d": 24 * 7,
  "30d": 24 * 30,
};

const pad = (value: number) => String(value).padStart(2, "0");

/** "2026-12-07T15:30" for a datetime-local input, in the user's time zone. */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Whether the endpoint asks for the project's credentials, none, or its own. */
export function AuthModeSelect({
  id,
  value,
  onChange,
  projectAuthType,
}: {
  id?: string;
  value: AuthMode;
  onChange: (value: AuthMode) => void;
  projectAuthType: ProjectAuthType;
}) {
  const { t } = useTranslation();
  return (
    <Select
      id={id}
      value={value}
      onValueChange={onChange}
      options={[
        {
          value: "INHERIT",
          label: t("editor.auth.inherit", { type: t(`editor.auth.types.${projectAuthType}`) }),
        },
        { value: "NONE", label: t("editor.auth.none") },
        { value: "CUSTOM", label: t("editor.auth.custom") },
      ]}
      className="rounded-xl"
    />
  );
}

/**
 * When the endpoint stops answering: a preset (in 1 hour, 1 day...) or a date. The value is an
 * ISO date-time, or "" for no expiry.
 */
export function ExpiryField({
  id,
  value,
  onChange,
  className = "h-10",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  if (value) {
    return (
      <div className="flex gap-2">
        <input
          id={id}
          type="datetime-local"
          value={toLocalInput(value)}
          onChange={(event) =>
            onChange(event.target.value ? new Date(event.target.value).toISOString() : "")
          }
          className={`${className} min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-fg outline-none focus:border-brand`}
        />
        <button
          type="button"
          onClick={() => onChange("")}
          className={`${className} shrink-0 rounded-xl border border-line px-3 text-xs text-fg-muted transition-colors hover:bg-subtle hover:text-fg`}
        >
          {t("editor.expiry.clear")}
        </button>
      </div>
    );
  }
  return (
    <Select
      id={id}
      value="none"
      onValueChange={(preset) => {
        const hours = preset === "custom" ? 24 : PRESET_HOURS[preset as ExpiryPreset];
        if (hours) onChange(new Date(Date.now() + hours * 3_600_000).toISOString());
      }}
      options={EXPIRY_PRESETS.map((preset) => ({
        value: preset,
        label: t(`editor.expiry.${preset}`),
      }))}
      className="rounded-xl"
    />
  );
}
