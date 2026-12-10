import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconRepeat, IconWarning } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/api-error";

import { generatePassword, useCreateUser, useResetPassword, useUpdateUser, type User } from "./api";

const ROLES = ["USER", "ADMIN"] as const;
type Role = (typeof ROLES)[number];

/** A field's message from the server, when it rejected that field. */
const fieldError = (error: unknown, field: string) =>
  error instanceof ApiError
    ? error.fieldErrors.find((item) => item.field === field)?.message
    : undefined;

/** A password shown once, to copy and hand over, with a button for another one. */
function PasswordBox({ value, onRegenerate }: { value: string; onRegenerate?: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 items-center gap-1 rounded-lg bg-subtle py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 truncate font-mono text-sm tracking-wide">{value}</code>
      {onRegenerate && (
        <button
          type="button"
          onClick={onRegenerate}
          aria-label={t("admin.password.regenerate")}
          className="grid size-8 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-surface hover:text-fg"
        >
          <IconRepeat className="size-4" aria-hidden />
        </button>
      )}
      <CopyButton value={value} label={t("admin.password.copy")} />
    </div>
  );
}

/** What to hand over once an account is ready: the username and the password, to copy. */
function Credentials({ username, password }: { username: string; password: string }) {
  const { t } = useTranslation();
  const both = t("admin.created.both", { username, password, url: globalThis.location.origin });
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
        <dt className="text-fg-muted">{t("admin.form.username")}</dt>
        <dd className="font-mono">@{username}</dd>
        <dt className="text-fg-muted">{t("admin.form.password")}</dt>
        <dd>
          <PasswordBox value={password} />
        </dd>
      </dl>
      <p className="flex items-start gap-2 text-sm text-warning">
        <IconWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t("admin.created.onlyOnce")}
      </p>
      <Button
        type="button"
        variant="secondary"
        className="self-start"
        onClick={() =>
          void navigator.clipboard
            .writeText(both)
            .then(() => toast.success(t("admin.created.copied")))
        }
      >
        {t("admin.created.copyBoth")}
      </Button>
    </div>
  );
}

/** Creates an account with a generated password, or edits one's name, email and role. */
export function UserDialog({ user, onDone }: { user?: User; onDone: () => void }) {
  const { t } = useTranslation();
  const create = useCreateUser();
  const update = useUpdateUser();
  const [name, setName] = useState(user?.name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [role, setRole] = useState<Role>(user?.role ?? "USER");
  const [password, setPassword] = useState(generatePassword);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const mutation = user ? update : create;
  const invalid = !name.trim() || !email.trim() || (!user && !username.trim());

  if (created) {
    return (
      <DialogContent
        title={t("admin.created.title")}
        description={t("admin.created.description")}
        footer={<Button onClick={onDone}>{t("admin.created.done")}</Button>}
      >
        <Credentials username={created.username} password={created.password} />
      </DialogContent>
    );
  }

  const onError = (error: unknown) => {
    if (error instanceof ApiError && error.fieldErrors.length > 0) return;
    toast.error(
      error instanceof ApiError && error.status === 409
        ? t("admin.toasts.taken")
        : error instanceof ApiError && error.detail
          ? error.detail
          : t("admin.toasts.saveFailed"),
    );
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (invalid) return;
    if (user) {
      update.mutate(
        {
          id: user.id,
          body: { name: name.trim(), email: email.trim(), role, enabled: user.enabled },
        },
        {
          onSuccess: () => {
            toast.success(t("admin.toasts.saved"), name.trim());
            onDone();
          },
          onError,
        },
      );
    } else {
      create.mutate(
        { name: name.trim(), username: username.trim(), email: email.trim(), password, role },
        {
          onSuccess: (saved) => setCreated({ username: saved.username, password }),
          onError,
        },
      );
    }
  };

  return (
    <DialogContent
      title={user ? t("admin.form.editTitle", { name: user.name }) : t("admin.form.newTitle")}
      description={user ? undefined : t("admin.form.newDescription")}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="user-form" disabled={invalid || mutation.isPending}>
            {user ? t("editor.save") : t("admin.form.create")}
          </Button>
        </>
      }
    >
      <form id="user-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("admin.form.name")} error={fieldError(mutation.error, "name")}>
            {(control) => (
              <Input
                {...control}
                value={name}
                maxLength={80}
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Field
            label={t("admin.form.username")}
            hint={user ? t("admin.form.usernameFixed") : undefined}
            error={fieldError(mutation.error, "username")}
          >
            {(control) => (
              <Input
                {...control}
                value={username}
                disabled={Boolean(user)}
                maxLength={40}
                autoComplete="off"
                spellCheck={false}
                className="font-mono"
                onChange={(event) => setUsername(event.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label={t("admin.form.email")} error={fieldError(mutation.error, "email")}>
          {(control) => (
            <Input
              {...control}
              type="email"
              value={email}
              autoComplete="off"
              onChange={(event) => setEmail(event.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("admin.form.role")}</span>
          <SegmentedControl
            legend={t("admin.form.role")}
            name="user-role"
            value={role}
            onChange={setRole}
            options={ROLES.map((option) => ({
              value: option,
              label: t(`account.roles.${option}`),
            }))}
          />
          <p className="text-xs text-fg-subtle">{t(`admin.form.roleHint.${role}`)}</p>
        </div>
        {!user && (
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t("admin.form.password")}</span>
            <PasswordBox value={password} onRegenerate={() => setPassword(generatePassword())} />
            <p className="text-xs text-fg-subtle">{t("admin.form.passwordHint")}</p>
          </div>
        )}
      </form>
    </DialogContent>
  );
}

/** Gives an account a new generated password, shown once to hand over. */
export function ResetPasswordDialog({ user, onDone }: { user: User; onDone: () => void }) {
  const { t } = useTranslation();
  const reset = useResetPassword();
  const [password, setPassword] = useState(generatePassword);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <DialogContent
        title={t("admin.password.doneTitle")}
        description={t("admin.password.doneDescription", { name: user.name })}
        footer={<Button onClick={onDone}>{t("admin.created.done")}</Button>}
      >
        <Credentials username={user.username} password={password} />
      </DialogContent>
    );
  }

  return (
    <DialogContent
      title={t("admin.password.title", { name: user.name })}
      description={t("admin.password.description")}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button
            disabled={reset.isPending}
            onClick={() =>
              reset.mutate(
                { id: user.id, newPassword: password },
                {
                  onSuccess: () => setDone(true),
                  onError: () => toast.error(t("admin.toasts.resetFailed")),
                },
              )
            }
          >
            {t("admin.password.submit")}
          </Button>
        </>
      }
    >
      <PasswordBox value={password} onRegenerate={() => setPassword(generatePassword())} />
    </DialogContent>
  );
}
