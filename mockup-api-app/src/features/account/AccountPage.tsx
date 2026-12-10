import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconKey,
  IconLock,
  IconPlus,
  IconWarning,
  NavAccount,
  NavSettings,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { useCurrentUser } from "@/features/auth/api";
import { LANGUAGES, readLanguage, saveLanguage, type Language } from "@/features/docs/snippets";
import { SettingRow, SettingsGroup } from "@/features/settings/SettingsSection";
import { useNow } from "@/features/streams/stream-live";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";
import { useTheme, type Theme } from "@/lib/theme";

import {
  passwordStrength,
  useChangePassword,
  useCreateToken,
  useRevokeToken,
  useTokens,
  useUpdateProfile,
  type AccessToken,
} from "./api";

const THEMES: readonly Theme[] = ["light", "dark", "system"];
const STRENGTH_KEYS = [
  "account.password.strength.0",
  "account.password.strength.1",
  "account.password.strength.2",
  "account.password.strength.3",
  "account.password.strength.4",
] as const;
const EXPIRATIONS = ["30", "90", "365", "never"] as const;
const DATE = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", year: "numeric" });

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

/** The message of a failed request, by field when the server says which. */
function problemOf(error: unknown, field?: string) {
  if (!(error instanceof ApiError)) return null;
  const match = field ? error.fieldErrors.find((item) => item.field === field) : undefined;
  return match?.message ?? null;
}

function ProfileGroup() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const save = useUpdateProfile();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const dirty = name.trim() !== user.name || email.trim() !== user.email;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate(
      { name: name.trim(), email: email.trim() },
      {
        onSuccess: () => toast.success(t("account.profile.saved")),
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 409
              ? t("account.profile.emailTaken")
              : t("account.profile.saveFailed"),
          ),
      },
    );
  };

  return (
    <SettingsGroup
      id="profile"
      icon={NavAccount}
      title={t("account.profile.title")}
      description={t("account.profile.description")}
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <SettingRow label={t("account.profile.name")} htmlFor="account-name">
          <Input
            id="account-name"
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        </SettingRow>
        <SettingRow label={t("account.profile.email")} htmlFor="account-email">
          <Input
            id="account-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            aria-invalid={Boolean(problemOf(save.error, "email"))}
          />
        </SettingRow>
        <SettingRow label={t("account.profile.username")}>
          <p className="font-mono text-sm text-fg-muted sm:text-right">@{user.username}</p>
        </SettingRow>
        <p className="text-xs text-fg-subtle">{t("account.profile.managed")}</p>
        {dirty && (
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setName(user.name);
                setEmail(user.email);
              }}
            >
              {t("editor.discard")}
            </Button>
            <Button type="submit" disabled={save.isPending || !name.trim() || !email.trim()}>
              {save.isPending ? t("editor.saving") : t("editor.save")}
            </Button>
          </div>
        )}
      </form>
    </SettingsGroup>
  );
}

function StrengthMeter({ password }: { password: string }) {
  const { t } = useTranslation();
  const score = passwordStrength(password);
  if (!password) return <p className="text-xs text-fg-subtle">{t("account.password.rule")}</p>;
  const tone = score <= 1 ? "bg-danger" : score === 2 ? "bg-warning" : "bg-success";
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden className="flex flex-1 gap-1">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn("h-1 flex-1 rounded-full", step <= Math.max(score, 1) ? tone : "bg-line")}
          />
        ))}
      </span>
      <span className="text-xs text-fg-muted">{t(STRENGTH_KEYS[score] ?? STRENGTH_KEYS[0])}</span>
    </div>
  );
}

function PasswordGroup() {
  const { t } = useTranslation();
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const mismatch = repeat !== "" && repeat !== next;
  const ready = current !== "" && passwordStrength(next) > 0 && repeat === next;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    change.mutate(
      { currentPassword: current, newPassword: next },
      {
        onSuccess: () => {
          setCurrent("");
          setNext("");
          setRepeat("");
          toast.success(t("account.password.changed"));
        },
        onError: (error) =>
          toast.error(
            error instanceof ApiError && error.status === 422
              ? t("account.password.wrongCurrent")
              : t("account.password.failed"),
          ),
      },
    );
  };

  return (
    <SettingsGroup
      id="password"
      icon={IconLock}
      title={t("account.password.title")}
      description={t("account.password.description")}
    >
      <form onSubmit={submit} className="flex flex-col gap-5">
        <SettingRow label={t("account.password.current")} htmlFor="password-current">
          <Input
            id="password-current"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
          />
        </SettingRow>
        <SettingRow label={t("account.password.new")} htmlFor="password-new">
          <div className="flex flex-col gap-2">
            <Input
              id="password-new"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(event) => setNext(event.target.value)}
            />
            <StrengthMeter password={next} />
          </div>
        </SettingRow>
        <SettingRow label={t("account.password.repeat")} htmlFor="password-repeat">
          <div className="flex flex-col gap-1.5">
            <Input
              id="password-repeat"
              type="password"
              autoComplete="new-password"
              value={repeat}
              aria-invalid={mismatch}
              onChange={(event) => setRepeat(event.target.value)}
            />
            {mismatch && <p className="text-xs text-danger">{t("account.password.mismatch")}</p>}
          </div>
        </SettingRow>
        <div className="flex justify-end border-t border-line pt-4">
          <Button type="submit" disabled={!ready || change.isPending}>
            {change.isPending ? t("editor.saving") : t("account.password.submit")}
          </Button>
        </div>
      </form>
    </SettingsGroup>
  );
}

function PreferencesGroup() {
  const { t } = useTranslation();
  const [theme, setTheme] = useTheme();
  const [language, setLanguage] = useState<Language>(readLanguage);
  return (
    <SettingsGroup
      id="preferences"
      icon={NavSettings}
      title={t("account.preferences.title")}
      description={t("account.preferences.description")}
    >
      <div className="flex flex-col gap-5">
        <SettingRow label={t("account.preferences.theme")}>
          <div className="flex sm:justify-end">
            <SegmentedControl
              legend={t("account.preferences.theme")}
              name="account-theme"
              value={theme}
              onChange={setTheme}
              options={THEMES.map((option) => ({
                value: option,
                label: t(`account.preferences.themes.${option}`),
              }))}
            />
          </div>
        </SettingRow>
        <SettingRow label={t("account.preferences.language")}>
          <Select
            value={language}
            onValueChange={(next) => {
              setLanguage(next);
              saveLanguage(next);
            }}
            aria-label={t("account.preferences.language")}
            options={LANGUAGES.map((option) => ({
              value: option,
              label: t(`docs.languages.${option}`),
            }))}
          />
        </SettingRow>
      </div>
    </SettingsGroup>
  );
}

/** A token's dates in a line: created, last used and when it expires. */
function TokenRow({ token, onRevoke }: { token: AccessToken; onRevoke: () => void }) {
  const { t, i18n } = useTranslation();
  const now = useNow(60_000);
  const expired = token.expiresAt !== null && Date.parse(token.expiresAt) < now;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0">
      <IconKey className="size-[18px] shrink-0 text-fg-subtle" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{token.name}</span>
          <code className="font-mono text-xs text-fg-subtle">{token.prefix}…</code>
          {expired && <Badge tone="danger">{t("account.tokens.expired")}</Badge>}
        </p>
        <p className="flex flex-wrap gap-x-4 text-xs text-fg-muted">
          <span>
            {token.lastUsedAt
              ? t("account.tokens.used", { when: relativeTime(token.lastUsedAt, i18n.language) })
              : t("account.tokens.neverUsed")}
          </span>
          <span className="text-fg-subtle">
            {token.expiresAt
              ? t("account.tokens.expires", { date: DATE.format(new Date(token.expiresAt)) })
              : t("account.tokens.noExpiry")}
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={onRevoke}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-sm text-fg-muted transition-colors hover:bg-danger/10 hover:text-danger"
      >
        <IconDelete className="size-4" aria-hidden />
        {t("account.tokens.revoke")}
      </button>
    </li>
  );
}

function NewTokenDialog({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const create = useCreateToken();
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState<(typeof EXPIRATIONS)[number]>("90");
  const [created, setCreated] = useState<string | null>(null);
  const example = `curl ${globalThis.location.origin}/api/projects \\\n  -H "Authorization: Bearer ${created ?? ""}"`;

  if (created) {
    return (
      <DialogContent
        title={t("account.tokens.createdTitle")}
        description={t("account.tokens.createdDescription")}
        className="max-w-xl"
        footer={<Button onClick={onDone}>{t("account.tokens.done")}</Button>}
      >
        <div className="flex flex-col gap-4">
          <div className="flex min-w-0 items-center gap-1 rounded-lg bg-subtle py-1.5 pr-1.5 pl-3">
            <code className="min-w-0 flex-1 truncate font-mono text-sm">{created}</code>
            <CopyButton value={created} label={t("account.tokens.copy")} />
          </div>
          <p className="flex items-start gap-2 text-sm text-warning">
            <IconWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t("account.tokens.onlyOnce")}
          </p>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("account.tokens.example")}</span>
            <CodeViewer value={example} language="text" label={t("account.tokens.example")} wrap />
          </div>
        </div>
      </DialogContent>
    );
  }

  return (
    <DialogContent
      title={t("account.tokens.newTitle")}
      description={t("account.tokens.newDescription")}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="new-token" disabled={!name.trim() || create.isPending}>
            {t("account.tokens.create")}
          </Button>
        </>
      }
    >
      <form
        id="new-token"
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          create.mutate(
            { name: name.trim(), expiresInDays: expiry === "never" ? null : Number(expiry) },
            {
              onSuccess: (token) => setCreated(token.token),
              onError: () => toast.error(t("account.tokens.createFailed")),
            },
          );
        }}
      >
        <Field label={t("account.tokens.name")} hint={t("account.tokens.nameHint")}>
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={60}
              placeholder={t("account.tokens.namePlaceholder")}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <Field label={t("account.tokens.expiry")}>
          {(control) => (
            <Select
              {...control}
              value={expiry}
              onValueChange={setExpiry}
              options={EXPIRATIONS.map((option) => ({
                value: option,
                label: t(`account.tokens.expiries.${option}`),
              }))}
            />
          )}
        </Field>
      </form>
    </DialogContent>
  );
}

function TokensGroup() {
  const { t } = useTranslation();
  const tokens = useTokens();
  const revoke = useRevokeToken();
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<AccessToken | null>(null);
  return (
    <SettingsGroup
      id="tokens"
      icon={IconKey}
      title={t("account.tokens.title")}
      description={t("account.tokens.description")}
    >
      <div className="flex flex-col gap-4">
        {tokens.isPending ? (
          <Skeleton className="h-14 rounded-lg" />
        ) : (tokens.data?.length ?? 0) === 0 ? (
          <p className="text-sm text-fg-muted">{t("account.tokens.empty")}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {tokens.data?.map((token) => (
              <TokenRow key={token.id} token={token} onRevoke={() => setRevoking(token)} />
            ))}
          </ul>
        )}
        <div className="flex border-t border-line pt-4">
          <Button variant="secondary" className="gap-2" onClick={() => setCreating(true)}>
            <IconPlus className="size-4" aria-hidden />
            {t("account.tokens.new")}
          </Button>
        </div>
      </div>

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && <NewTokenDialog onDone={() => setCreating(false)} />}
      </Dialog>

      <Dialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
        <DialogContent
          title={t("account.tokens.revokeTitle", { name: revoking?.name ?? "" })}
          description={t("account.tokens.revokeDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={revoke.isPending}
                onClick={() =>
                  revoking &&
                  revoke.mutate(revoking.id, {
                    onSuccess: () => {
                      toast.success(t("account.tokens.revoked"), revoking.name);
                      setRevoking(null);
                    },
                  })
                }
              >
                {t("account.tokens.revoke")}
              </Button>
            </>
          }
        />
      </Dialog>
    </SettingsGroup>
  );
}

/**
 * The signed-in user's account: who they are, their password, how the app looks for them and
 * the tokens their scripts use, each as a group with its explanation beside it.
 */
export function AccountPage() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  return (
    <div className="flex flex-col gap-10">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex items-center gap-5">
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-fg text-xl font-semibold text-canvas">
            {initials(user.name)}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="truncate text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {user.name}
            </h1>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted">
              <span className="font-mono">@{user.username}</span>
              <Badge tone={user.role === "ADMIN" ? "brand" : "neutral"}>
                {t(`account.roles.${user.role}`)}
              </Badge>
              <span>{t("account.since", { date: DATE.format(new Date(user.createdAt)) })}</span>
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-10">
        <ProfileGroup />
        <PasswordGroup />
        <PreferencesGroup />
        <TokensGroup />
      </div>
    </div>
  );
}
