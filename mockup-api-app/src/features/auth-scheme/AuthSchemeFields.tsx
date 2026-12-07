import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconEye, IconEyeClosed } from "@/components/icons";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

import {
  MIN_JWT_SECRET_BYTES,
  randomSecret,
  type AuthConfigured,
  type AuthDraft,
  type AuthErrors,
  type AuthType,
} from "./auth-scheme";

/**
 * The scheme as cards and, below, the credentials it needs. Shared by the project settings and
 * by endpoints with their own authentication, so both look and validate the same.
 */
export function AuthSchemeFields({
  draft,
  onChange,
  types,
  configured,
  errors,
  name,
}: {
  draft: AuthDraft;
  onChange: (patch: Partial<AuthDraft>) => void;
  /** The schemes offered, in order. */
  types: readonly AuthType[];
  configured: AuthConfigured;
  /** Errors to show; leave empty until the user tries to save. */
  errors: AuthErrors;
  /** Name of the radio group, unique on the page. */
  name: string;
}) {
  const { t } = useTranslation();
  const errorOf = (key: keyof AuthDraft) => {
    const message = errors[key];
    return message ? t(message, { min: MIN_JWT_SECRET_BYTES }) : undefined;
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset
        className={cn(
          "grid grid-cols-2 gap-2",
          types.length === 4 ? "lg:grid-cols-4" : "sm:grid-cols-3",
        )}
      >
        <legend className="sr-only">{t("settings.auth.type")}</legend>
        {types.map((type) => {
          const selected = draft.type === type;
          return (
            <label
              key={type}
              className={cn(
                "relative flex cursor-pointer flex-col gap-1 rounded-xl border px-3.5 py-3 transition-colors",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                selected
                  ? "border-brand bg-brand-soft/40"
                  : "border-line hover:border-line-strong hover:bg-subtle/50",
              )}
            >
              <input
                type="radio"
                name={name}
                checked={selected}
                onChange={() => onChange({ type })}
                className="sr-only"
              />
              <span className="flex items-center justify-between gap-2 text-sm font-medium">
                {t(`settings.auth.types.${type}`)}
                {selected && <IconCheck className="size-4 text-brand" aria-hidden />}
              </span>
              <span className="truncate font-mono text-[11px] text-fg-subtle">
                {t(`settings.auth.sends.${type}`)}
              </span>
            </label>
          );
        })}
      </fieldset>

      {draft.type === "API_KEY" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("settings.auth.header")} error={errorOf("apiKeyHeader")}>
            {(control) => (
              <Input
                {...control}
                value={draft.apiKeyHeader}
                onChange={(event) => onChange({ apiKeyHeader: event.target.value })}
                className="font-mono"
                maxLength={100}
                spellCheck={false}
              />
            )}
          </Field>
          <SecretField
            label={t("settings.auth.apiKey")}
            value={draft.apiKeyValue}
            onChange={(apiKeyValue) => onChange({ apiKeyValue })}
            configured={configured.apiKeyValue}
            error={errorOf("apiKeyValue")}
            maxLength={255}
            generate={() => `mk_${randomSecret(24)}`}
          />
        </div>
      )}

      {draft.type === "BEARER" && (
        <SecretField
          label={t("settings.auth.jwtSecret")}
          value={draft.jwtSecret}
          onChange={(jwtSecret) => onChange({ jwtSecret })}
          configured={configured.jwtSecret}
          error={errorOf("jwtSecret")}
          maxLength={512}
          generate={() => randomSecret(MIN_JWT_SECRET_BYTES)}
        />
      )}

      {draft.type === "BASIC" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("settings.auth.username")} error={errorOf("basicUsername")}>
            {(control) => (
              <Input
                {...control}
                value={draft.basicUsername}
                onChange={(event) => onChange({ basicUsername: event.target.value })}
                maxLength={100}
                autoComplete="off"
              />
            )}
          </Field>
          <SecretField
            label={t("settings.auth.password")}
            value={draft.basicPassword}
            onChange={(basicPassword) => onChange({ basicPassword })}
            configured={configured.basicPassword}
            error={errorOf("basicPassword")}
            maxLength={255}
          />
        </div>
      )}
    </div>
  );
}

/** A write-only secret: hidden by default, with a mark when one is already stored. */
function SecretField({
  label,
  value,
  onChange,
  configured,
  error,
  maxLength,
  generate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  configured: boolean;
  error: string | undefined;
  maxLength: number;
  generate?: () => string;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <Field
      label={label}
      error={error}
      labelAside={
        configured && !value ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
            <IconCheck className="size-3.5" aria-hidden />
            {t("settings.auth.configured")}
          </span>
        ) : undefined
      }
    >
      {(control) => (
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Input
              {...control}
              type={visible ? "text" : "password"}
              value={value}
              onChange={(event) => onChange(event.target.value)}
              placeholder={configured ? t("settings.auth.keepSecret") : undefined}
              className="pr-10 font-mono"
              maxLength={maxLength}
              autoComplete="new-password"
              spellCheck={false}
            />
            <button
              type="button"
              onClick={() => setVisible((current) => !current)}
              aria-label={visible ? t("settings.auth.hide") : t("settings.auth.show")}
              className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              {visible ? (
                <IconEyeClosed className="size-4" aria-hidden />
              ) : (
                <IconEye className="size-4" aria-hidden />
              )}
            </button>
          </div>
          {generate && (
            <button
              type="button"
              onClick={() => {
                onChange(generate());
                setVisible(true);
              }}
              className="h-10 shrink-0 rounded-md border border-line px-3 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              {t("settings.auth.generate")}
            </button>
          )}
        </div>
      )}
    </Field>
  );
}
