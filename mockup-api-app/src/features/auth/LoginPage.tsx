import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldErrors } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useSearchParams } from "react-router";

import { Logo } from "@/components/brand/Logo";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { FullPageLoader } from "@/components/ui/Loader";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";

import { useLogin, useSession } from "./api";
import {
  isValidationKey,
  loginSchema,
  PASSWORD_MAX_LENGTH,
  USERNAME_MAX_LENGTH,
  type LoginValues,
} from "./login-schema";
import { redirectTarget } from "./redirect";

const MAX_LENGTHS: Record<keyof LoginValues, number> = {
  username: USERNAME_MAX_LENGTH,
  password: PASSWORD_MAX_LENGTH,
};

export function LoginPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const session = useSession();
  const login = useLogin();

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  if (session.isPending) {
    return <FullPageLoader label={t("common.loading")} />;
  }

  if (session.data) {
    return <Navigate to={redirectTarget(searchParams)} replace />;
  }

  const onSubmit = form.handleSubmit((values) => {
    login.mutate(values, {
      onError: (error) => {
        // Field errors from the server land next to their input; the rest show in the banner.
        if (error instanceof ApiError) {
          for (const { field, message } of error.fieldErrors) {
            if (field === "username" || field === "password") {
              form.setError(field, { type: "server", message });
            }
          }
        }
        form.resetField("password", { keepError: true });
      },
    });
  });

  const fieldError = (errors: FieldErrors<LoginValues>, name: keyof LoginValues) => {
    const error = errors[name];
    if (!error?.message) {
      return undefined;
    }
    // Client-side messages are translation keys; server messages arrive ready to show.
    return isValidationKey(error.message)
      ? t(error.message, { max: MAX_LENGTHS[name] })
      : error.message;
  };

  const { errors } = form.formState;
  const bannerMessage = login.error ? loginErrorMessage(login.error, t) : undefined;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-10 inline-flex">
          <Logo className="h-7" />
        </Link>

        <h1 className="text-2xl font-semibold tracking-tight">{t("auth.login.title")}</h1>
        <p className="mt-1.5 text-sm text-fg-muted">{t("auth.login.subtitle")}</p>

        <form
          noValidate
          onSubmit={(event) => void onSubmit(event)}
          className="mt-8 flex flex-col gap-5"
        >
          {bannerMessage && <Alert tone="danger">{bannerMessage}</Alert>}

          <Field label={t("auth.login.username")} error={fieldError(errors, "username")}>
            {(control) => (
              <Input
                {...control}
                {...form.register("username")}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
              />
            )}
          </Field>

          <Field label={t("auth.login.password")} error={fieldError(errors, "password")}>
            {(control) => (
              <Input
                {...control}
                {...form.register("password")}
                type="password"
                autoComplete="current-password"
              />
            )}
          </Field>

          <Button type="submit" disabled={login.isPending} className="mt-1 w-full">
            {login.isPending ? t("auth.login.submitting") : t("auth.login.submit")}
          </Button>
        </form>

        <p className="mt-8 text-center text-xs text-fg-subtle">{t("auth.login.accountsNote")}</p>
      </div>
    </main>
  );
}

/** Banner text for a failed sign-in, or `undefined` when the errors are already shown per field. */
function loginErrorMessage(
  error: Error,
  t: ReturnType<typeof useTranslation>["t"],
): string | undefined {
  if (error instanceof ApiError) {
    if (error.is("invalid-credentials")) {
      return t("auth.login.invalidCredentials");
    }
    if (error.is(NETWORK_ERROR)) {
      return t("errors.network");
    }
    if (error.fieldErrors.length > 0) {
      return undefined;
    }
  }
  return t("errors.unexpected");
}
