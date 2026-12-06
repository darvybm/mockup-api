import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";

import { pathParams, type EndpointFormValues } from "./endpoint-form";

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

/** Name, authentication, expiry, detected parameters and description of the endpoint. */
export function EndpointMeta({
  projectAuthType,
  fieldError,
}: {
  projectAuthType: "NONE" | "API_KEY" | "BEARER" | "BASIC";
  fieldError: (path: "name" | "description" | "expiresAt") => string | undefined;
}) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();
  const [path, expiresAt] = useWatch({ control, name: ["pathTemplate", "expiresAt"] });
  const params = pathParams(path);

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Field label={t("endpoints.create.name")} error={fieldError("name")}>
        {(fieldControl) => (
          <Input
            {...fieldControl}
            {...register("name")}
            placeholder={t("endpoints.create.namePlaceholder")}
            autoComplete="off"
            className="h-10 rounded-xl"
          />
        )}
      </Field>

      <Field label={t("editor.auth.label")}>
        {(fieldControl) => (
          <Controller
            control={control}
            name="authMode"
            render={({ field }) => (
              <Select
                id={fieldControl.id}
                value={field.value}
                onValueChange={field.onChange}
                options={[
                  {
                    value: "INHERIT",
                    label: t("editor.auth.inherit", {
                      type: t(`editor.auth.types.${projectAuthType}`),
                    }),
                  },
                  { value: "NONE", label: t("editor.auth.none") },
                ]}
                className="rounded-xl"
              />
            )}
          />
        )}
      </Field>

      <Field label={t("editor.expiry.label")} error={fieldError("expiresAt")}>
        {(fieldControl) => (
          <Controller
            control={control}
            name="expiresAt"
            render={({ field }) =>
              field.value ? (
                <div className="flex gap-2">
                  <input
                    id={fieldControl.id}
                    type="datetime-local"
                    value={toLocalInput(field.value)}
                    onChange={(event) =>
                      field.onChange(
                        event.target.value ? new Date(event.target.value).toISOString() : "",
                      )
                    }
                    className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm text-fg outline-none focus:border-brand"
                  />
                  <button
                    type="button"
                    onClick={() => field.onChange("")}
                    className="h-10 shrink-0 rounded-xl border border-line px-3 text-xs text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
                  >
                    {t("editor.expiry.clear")}
                  </button>
                </div>
              ) : (
                <Select
                  id={fieldControl.id}
                  value={expiresAt ? "custom" : "none"}
                  onValueChange={(preset) => {
                    const hours = PRESET_HOURS[preset];
                    if (hours) {
                      field.onChange(new Date(Date.now() + hours * 3_600_000).toISOString());
                    } else if (preset === "custom") {
                      field.onChange(new Date(Date.now() + 24 * 3_600_000).toISOString());
                    }
                  }}
                  options={EXPIRY_PRESETS.map((preset) => ({
                    value: preset,
                    label: t(`editor.expiry.${preset}`),
                  }))}
                  className="rounded-xl"
                />
              )
            }
          />
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">{t("editor.params")}</span>
        <div className="flex min-h-10 flex-wrap items-center gap-1.5">
          {params.length === 0 ? (
            <span className="text-xs text-fg-subtle">{t("editor.noParams")}</span>
          ) : (
            params.map((param) => (
              <span
                key={param}
                className="rounded-lg bg-brand-soft/60 px-2 py-1 font-mono text-xs text-brand-soft-fg"
              >
                {param}
                <span className="ml-1.5 text-brand-soft-fg/60">path</span>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="md:col-span-2 xl:col-span-4">
        <Field label={t("editor.description")} error={fieldError("description")}>
          {(fieldControl) => (
            <Textarea
              {...fieldControl}
              {...register("description")}
              rows={2}
              placeholder={t("editor.descriptionPlaceholder")}
              className="min-h-0 resize-y rounded-xl"
            />
          )}
        </Field>
      </div>
    </div>
  );
}
