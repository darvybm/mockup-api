import { Controller, useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";

import { CustomAuthFields } from "./CustomAuthFields";
import { pathParams, type EndpointFormValues } from "./endpoint-form";
import { AuthModeSelect, ExpiryField, type ProjectAuthType } from "./endpoint-fields";

/** Name, authentication, expiry, detected parameters and description of the endpoint. */
export function EndpointMeta({
  projectAuthType,
  fieldError,
}: {
  projectAuthType: ProjectAuthType;
  fieldError: (path: "name" | "description" | "expiresAt") => string | undefined;
}) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();
  const [path, authMode] = useWatch({ control, name: ["pathTemplate", "authMode"] });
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
              <AuthModeSelect
                id={fieldControl.id}
                value={field.value}
                onChange={field.onChange}
                projectAuthType={projectAuthType}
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
            render={({ field }) => (
              <ExpiryField id={fieldControl.id} value={field.value} onChange={field.onChange} />
            )}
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

      {authMode === "CUSTOM" && (
        <div className="md:col-span-2 xl:col-span-4">
          <CustomAuthFields />
        </div>
      )}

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
