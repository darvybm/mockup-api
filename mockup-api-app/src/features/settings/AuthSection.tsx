import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconEye, IconEyeClosed, IconShield } from "@/components/icons";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { toast } from "@/components/ui/toast";
import {
  useUpdateProjectAuth,
  type AuthSettingsRequest,
  type Project,
} from "@/features/projects/api";
import { cn } from "@/lib/cn";

import { byteLength, MIN_JWT_SECRET_BYTES, randomSecret } from "./settings-rules";
import { SettingsSection } from "./SettingsSection";

type AuthType = AuthSettingsRequest["type"];

const AUTH_TYPES: readonly AuthType[] = ["NONE", "API_KEY", "BEARER", "BASIC"];

interface AuthDraft {
  type: AuthType;
  apiKeyHeader: string;
  apiKeyValue: string;
  jwtSecret: string;
  basicUsername: string;
  basicPassword: string;
}

function draftOf(auth: Project["auth"]): AuthDraft {
  return {
    type: auth.type,
    apiKeyHeader: auth.apiKeyHeader ?? "X-API-Key",
    apiKeyValue: "",
    jwtSecret: "",
    basicUsername: auth.basicUsername ?? "",
    basicPassword: "",
  };
}

/**
 * What the mock asks its callers for. Secrets are write-only: the server only says whether each
 * one is set, so an empty secret field keeps the stored value.
 */
export function AuthSection({ project }: { project: Project }) {
  const { t } = useTranslation();
  const save = useUpdateProjectAuth(project.id);
  const saved = project.auth;
  const [draft, setDraft] = useState(() => draftOf(saved));
  const set = (patch: Partial<AuthDraft>) => setDraft((current) => ({ ...current, ...patch }));

  // A secret counts as set only when the saved scheme is the one being edited.
  const sameType = draft.type === saved.type;
  const configured = {
    apiKeyValue: sameType && saved.apiKeyConfigured,
    jwtSecret: sameType && saved.jwtSecretConfigured,
    basicPassword: sameType && saved.basicPasswordConfigured,
  };

  const initial = draftOf(saved);
  const dirty = (Object.keys(initial) as (keyof AuthDraft)[]).some(
    (key) => draft[key] !== initial[key],
  );

  const errors: Partial<Record<keyof AuthDraft, string>> = {};
  if (draft.type === "API_KEY") {
    if (!draft.apiKeyHeader.trim()) errors.apiKeyHeader = t("errors.required");
    if (!draft.apiKeyValue && !configured.apiKeyValue) errors.apiKeyValue = t("errors.required");
  }
  if (draft.type === "BEARER" && (draft.jwtSecret || !configured.jwtSecret)) {
    if (byteLength(draft.jwtSecret) < MIN_JWT_SECRET_BYTES) {
      errors.jwtSecret = t("settings.auth.secretTooShort", { min: MIN_JWT_SECRET_BYTES });
    }
  }
  if (draft.type === "BASIC") {
    if (!draft.basicUsername.trim()) errors.basicUsername = t("errors.required");
    if (!draft.basicPassword && !configured.basicPassword) {
      errors.basicPassword = t("errors.required");
    }
  }
  const valid = Object.keys(errors).length === 0;
  const [showErrors, setShowErrors] = useState(false);
  const errorOf = (key: keyof AuthDraft) => (showErrors ? errors[key] : undefined);

  const onSave = () => {
    if (!valid) {
      setShowErrors(true);
      return;
    }
    const body: AuthSettingsRequest = { type: draft.type };
    if (draft.type === "API_KEY") {
      body.apiKeyHeader = draft.apiKeyHeader.trim();
      if (draft.apiKeyValue) body.apiKeyValue = draft.apiKeyValue;
    }
    if (draft.type === "BEARER" && draft.jwtSecret) body.jwtSecret = draft.jwtSecret;
    if (draft.type === "BASIC") {
      body.basicUsername = draft.basicUsername.trim();
      if (draft.basicPassword) body.basicPassword = draft.basicPassword;
    }
    save.mutate(body, {
      onSuccess: (updated) => {
        setDraft(draftOf(updated.auth));
        setShowErrors(false);
        toast.success(t("settings.auth.saved"));
      },
    });
  };

  return (
    <SettingsSection
      id="auth"
      icon={IconShield}
      title={t("settings.sections.auth")}
      help={t("settings.auth.help")}
      dirty={dirty}
      saving={save.isPending}
      onSave={onSave}
      onDiscard={() => {
        setDraft(draftOf(saved));
        setShowErrors(false);
      }}
    >
      <fieldset className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <legend className="sr-only">{t("settings.auth.type")}</legend>
        {AUTH_TYPES.map((type) => {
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
                name="auth-type"
                checked={selected}
                onChange={() => {
                  set({ type });
                  setShowErrors(false);
                }}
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
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label={t("settings.auth.header")} error={errorOf("apiKeyHeader")}>
            {(control) => (
              <Input
                {...control}
                value={draft.apiKeyHeader}
                onChange={(event) => set({ apiKeyHeader: event.target.value })}
                className="font-mono"
                maxLength={100}
                spellCheck={false}
              />
            )}
          </Field>
          <SecretField
            label={t("settings.auth.apiKey")}
            value={draft.apiKeyValue}
            onChange={(apiKeyValue) => set({ apiKeyValue })}
            configured={configured.apiKeyValue}
            error={errorOf("apiKeyValue")}
            maxLength={255}
            generate={() => `mk_${randomSecret(24)}`}
          />
        </div>
      )}

      {draft.type === "BEARER" && (
        <div className="mt-5">
          <SecretField
            label={t("settings.auth.jwtSecret")}
            value={draft.jwtSecret}
            onChange={(jwtSecret) => set({ jwtSecret })}
            configured={configured.jwtSecret}
            error={errorOf("jwtSecret")}
            maxLength={512}
            generate={() => randomSecret(MIN_JWT_SECRET_BYTES)}
          />
        </div>
      )}

      {draft.type === "BASIC" && (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Field label={t("settings.auth.username")} error={errorOf("basicUsername")}>
            {(control) => (
              <Input
                {...control}
                value={draft.basicUsername}
                onChange={(event) => set({ basicUsername: event.target.value })}
                maxLength={100}
                autoComplete="off"
              />
            )}
          </Field>
          <SecretField
            label={t("settings.auth.password")}
            value={draft.basicPassword}
            onChange={(basicPassword) => set({ basicPassword })}
            configured={configured.basicPassword}
            error={errorOf("basicPassword")}
            maxLength={255}
          />
        </div>
      )}
    </SettingsSection>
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
