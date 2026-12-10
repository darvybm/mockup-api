import { useTranslation } from "react-i18next";

import { IconKey, IconLock, IconShield, IconUser } from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { Select } from "@/components/ui/Select";

import type { ConsoleAuth, ConsoleAuthType } from "./console-request";

const TYPES: readonly ConsoleAuthType[] = ["NONE", "API_KEY", "BEARER", "BASIC"];

const TYPE_ICON = {
  NONE: IconLock,
  API_KEY: IconKey,
  BEARER: IconShield,
  BASIC: IconUser,
} satisfies Record<ConsoleAuthType, unknown>;

const input =
  "h-10 w-full rounded-lg border border-line bg-surface px-3 font-mono text-[13px] outline-none transition-colors placeholder:text-fg-subtle focus:border-brand";

function Labelled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-medium sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center sm:gap-4">
      <span className="text-fg-muted">{label}</span>
      {children}
    </label>
  );
}

/**
 * The credentials the console adds to the request: the type on the left, its fields on the
 * right.
 */
export function AuthTab({
  auth,
  onChange,
  projectType,
}: {
  auth: ConsoleAuth;
  onChange: (auth: ConsoleAuth) => void;
  /** The project's scheme, marked among the options. */
  projectType: ConsoleAuthType;
}) {
  const { t } = useTranslation();
  const set = (patch: Partial<ConsoleAuth>) => onChange({ ...auth, ...patch });
  const Icon = TYPE_ICON[auth.type];
  const label = (type: ConsoleAuthType) =>
    type === projectType && type !== "NONE"
      ? `${t(`settings.auth.types.${type}`)} (${t("console.projectScheme")})`
      : t(`settings.auth.types.${type}`);

  return (
    <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="flex flex-col gap-2 md:border-r md:border-line md:pr-6">
        <span className="flex items-center gap-1.5 text-sm font-medium">
          {t("console.authType")}
          <HelpHint label={t("console.authType")}>{t("console.authHelp")}</HelpHint>
        </span>
        <Select
          value={auth.type}
          onValueChange={(type) => set({ type })}
          options={TYPES.map((type) => ({ value: type, label: label(type) }))}
          aria-label={t("console.authType")}
          leadingIcon={<Icon className="size-4 text-fg-muted" aria-hidden />}
        />
      </div>

      <div className="flex max-w-xl flex-col gap-4">
        <h3 className="text-[15px] font-semibold">{t(`settings.auth.types.${auth.type}`)}</h3>
        {auth.type === "API_KEY" && (
          <>
            <Labelled label={t("settings.auth.header")}>
              <input
                value={auth.apiKeyHeader}
                onChange={(event) => set({ apiKeyHeader: event.target.value })}
                spellCheck={false}
                className={input}
              />
            </Labelled>
            <Labelled label={t("settings.auth.apiKey")}>
              <input
                value={auth.apiKeyValue}
                onChange={(event) => set({ apiKeyValue: event.target.value })}
                spellCheck={false}
                autoComplete="off"
                className={input}
              />
            </Labelled>
          </>
        )}
        {auth.type === "BEARER" && (
          <Labelled label={t("console.token")}>
            <input
              value={auth.token}
              onChange={(event) => set({ token: event.target.value })}
              placeholder="eyJhbGciOiJIUzI1NiIs…"
              spellCheck={false}
              autoComplete="off"
              className={input}
            />
          </Labelled>
        )}
        {auth.type === "BASIC" && (
          <>
            <Labelled label={t("settings.auth.username")}>
              <input
                value={auth.username}
                onChange={(event) => set({ username: event.target.value })}
                autoComplete="off"
                className={input}
              />
            </Labelled>
            <Labelled label={t("settings.auth.password")}>
              <input
                type="password"
                value={auth.password}
                onChange={(event) => set({ password: event.target.value })}
                autoComplete="new-password"
                className={input}
              />
            </Labelled>
          </>
        )}
      </div>
    </div>
  );
}
