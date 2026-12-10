import { Controller, useFormContext, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { HelpHint } from "@/components/ui/HelpHint";
import {
  AUTH_SCHEMES,
  configuredFor,
  type AuthDraft,
  type AuthErrorKey,
  type AuthErrors,
  type AuthSettingsResponse,
} from "@/features/auth-scheme/auth-scheme";
import { AuthSchemeFields } from "@/features/auth-scheme/AuthSchemeFields";

/** The fields of a form that holds an endpoint's own authentication. */
interface CustomAuthForm {
  auth: AuthDraft;
  authSaved: AuthSettingsResponse | null;
}

const AUTH_FIELDS: readonly (keyof AuthDraft)[] = [
  "type",
  "apiKeyHeader",
  "apiKeyValue",
  "jwtSecret",
  "basicUsername",
  "basicPassword",
];

const isAuthErrorKey = (message: unknown): message is AuthErrorKey =>
  message === "errors.required" || message === "settings.auth.secretTooShort";

/**
 * The endpoint's own scheme and credentials, shown when its authentication is "custom". Used by
 * the editor and by the create dialog, inside their form.
 */
export function CustomAuthFields({ name = "endpoint-auth" }: { name?: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CustomAuthForm>();
  const saved = useWatch({ control, name: "authSaved" });
  const { errors } = useFormState({ control, name: "auth" });

  const authErrors: AuthErrors = {};
  const fieldErrors = errors.auth;
  for (const key of AUTH_FIELDS) {
    const message = fieldErrors?.[key]?.message;
    if (isAuthErrorKey(message)) authErrors[key] = message;
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-line bg-subtle/40 p-4">
      <div className="flex items-center gap-1.5">
        <span className="text-sm font-medium">{t("editor.auth.customLabel")}</span>
        <HelpHint label={t("editor.auth.customLabel")}>{t("editor.auth.customHelp")}</HelpHint>
        {authErrors.type && (
          <span className="ml-auto text-xs text-danger">{t("editor.auth.pickScheme")}</span>
        )}
      </div>
      <Controller
        control={control}
        name="auth"
        render={({ field }) => (
          <AuthSchemeFields
            name={name}
            draft={field.value}
            onChange={(patch) => field.onChange({ ...field.value, ...patch })}
            types={AUTH_SCHEMES}
            configured={configuredFor(saved, field.value.type)}
            errors={authErrors}
          />
        )}
      />
    </div>
  );
}
