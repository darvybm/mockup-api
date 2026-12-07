import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconGlobe, IconPlus } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { useUpdateProjectSettings, type Project } from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { MAX_ALLOWED_ORIGINS, normalizeOrigin } from "./settings-rules";
import { SettingRow, SettingsSection } from "./SettingsSection";

/** Whether browsers on other sites can call the mock, and from which origins. */
export function CorsSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const save = useUpdateProjectSettings(project.id);
  const saved = project.settings;
  const [enabled, setEnabled] = useState(saved.corsEnabled);
  const [origins, setOrigins] = useState(saved.allowedOrigins);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();

  const dirty =
    enabled !== saved.corsEnabled || origins.join("\n") !== saved.allowedOrigins.join("\n");

  const add = () => {
    const origin = normalizeOrigin(text);
    if (!origin) {
      setError(t("settings.cors.invalidOrigin"));
      return;
    }
    if (!origins.includes(origin)) setOrigins([...origins, origin]);
    setText("");
    setError(undefined);
  };

  const reset = (settings: Project["settings"]) => {
    setEnabled(settings.corsEnabled);
    setOrigins(settings.allowedOrigins);
    setText("");
    setError(undefined);
  };

  return (
    <SettingsSection
      id="cors"
      icon={IconGlobe}
      title={t("settings.sections.cors")}
      help={t("settings.cors.help")}
      dirty={dirty}
      saving={save.isPending}
      onSave={() =>
        save.mutate(
          { ...saved, corsEnabled: enabled, allowedOrigins: origins },
          {
            onSuccess: (updated) => {
              reset(updated.settings);
              toast.success(t("settings.cors.saved"));
            },
          },
        )
      }
      onDiscard={() => reset(saved)}
    >
      <div className="flex flex-col gap-5">
        <SettingRow label={t("settings.cors.enabled")} htmlFor="cors-enabled">
          <div className="flex sm:justify-end">
            <Switch id="cors-enabled" checked={enabled} onCheckedChange={setEnabled} />
          </div>
        </SettingRow>

        <div className={cn("flex flex-col gap-3", !enabled && "opacity-50")}>
          <div className="flex items-center gap-1.5">
            <label htmlFor="cors-origin" className="text-sm font-medium">
              {t("settings.cors.origins")}
            </label>
            <HelpHint label={t("settings.cors.origins")}>{t("settings.cors.originsHelp")}</HelpHint>
            <span className="ml-auto text-xs text-fg-subtle tabular-nums">
              {origins.length}/{MAX_ALLOWED_ORIGINS}
            </span>
          </div>

          <div className="flex gap-2">
            <Input
              id="cors-origin"
              value={text}
              disabled={!enabled || origins.length >= MAX_ALLOWED_ORIGINS}
              onChange={(event) => {
                setText(event.target.value);
                setError(undefined);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  add();
                }
              }}
              placeholder="https://app.example.com"
              aria-invalid={Boolean(error)}
              className="font-mono"
              spellCheck={false}
            />
            <button
              type="button"
              onClick={add}
              disabled={!enabled || !text.trim() || origins.length >= MAX_ALLOWED_ORIGINS}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-line px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <IconPlus className="size-4" aria-hidden />
              {t("settings.cors.add")}
            </button>
          </div>
          {error && <p className="-mt-1.5 text-xs text-danger">{error}</p>}

          {origins.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line-strong px-4 py-3 text-sm text-fg-subtle">
              {t("settings.cors.anyOrigin")}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {origins.map((origin) => (
                <li
                  key={origin}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-subtle/60 pr-1 pl-2.5 font-mono text-xs"
                >
                  {origin}
                  <button
                    type="button"
                    disabled={!enabled}
                    onClick={() => setOrigins(origins.filter((candidate) => candidate !== origin))}
                    aria-label={t("settings.cors.remove", { origin })}
                    className="grid size-6 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-surface hover:text-fg"
                  >
                    <IconClose className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </SettingsSection>
  );
}
