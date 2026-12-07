import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Controller, FormProvider, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconClose, IconInfo, IconPlus } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { authDraftOf, toAuthRequest } from "@/features/auth-scheme/auth-scheme";
import { cn } from "@/lib/cn";

import { HTTP_METHODS, useCreateEndpoint } from "./api";
import { METHOD_SOFT } from "./endpoint-styles";
import { CustomAuthFields } from "./editor/CustomAuthFields";
import { AuthModeSelect, ExpiryField, type ProjectAuthType } from "./editor/endpoint-fields";
import {
  DESCRIPTION_MAX_LENGTH,
  ENDPOINT_NAME_MAX_LENGTH,
  newEndpointSchema,
  PATH_MAX_LENGTH,
  type NewEndpointValues,
} from "./endpoint-schema";
import { PathTemplate } from "./PathTemplate";

const MAX_LENGTHS: Partial<Record<keyof NewEndpointValues, number>> = {
  name: ENDPOINT_NAME_MAX_LENGTH,
  pathTemplate: PATH_MAX_LENGTH,
  description: DESCRIPTION_MAX_LENGTH,
};

/** Small uppercase heading of each column. */
function ColumnTitle({ children }: { children: string }) {
  return (
    <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-fg-subtle uppercase">
      {children}
    </span>
  );
}

/**
 * "New endpoint": the route on the left (method, path, name and description) and its basic
 * settings on the right (authentication, expiry and whether it starts active, off by default).
 * It starts with a default success response, and creating it opens its detail page.
 */
export function NewEndpointDialog({
  projectId,
  publicId,
  projectAuthType,
}: {
  projectId: string;
  publicId: string;
  projectAuthType: ProjectAuthType;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateEndpoint(projectId);
  const form = useForm<NewEndpointValues>({
    resolver: zodResolver(newEndpointSchema),
    defaultValues: {
      method: "GET",
      pathTemplate: "/",
      name: "",
      description: "",
      authMode: "INHERIT",
      auth: authDraftOf(null, "API_KEY"),
      authSaved: null,
      expiresAt: "",
      // New endpoints start off: the user turns them on when they are ready.
      enabled: false,
    },
  });
  const [method, pathTemplate, authMode] = useWatch({
    control: form.control,
    name: ["method", "pathTemplate", "authMode"],
  });

  const onSubmit = form.handleSubmit((values) => {
    create.mutate(
      {
        name: values.name,
        description: values.description.trim() || undefined,
        method: values.method,
        pathTemplate: values.pathTemplate,
        enabled: values.enabled,
        authMode: values.authMode,
        ...(values.authMode === "CUSTOM" && { auth: toAuthRequest(values.auth) }),
        expiresAt: values.expiresAt || undefined,
        responses: [
          {
            name: t("endpoints.create.defaultResponse"),
            defaultResponse: true,
            statusCode: values.method === "POST" ? 201 : 200,
            contentType: "application/json",
            body: "{}",
          },
        ],
      },
      {
        onSuccess: (endpoint) => {
          toast.success(
            t(endpoint.enabled ? "endpoints.create.created" : "endpoints.create.createdOff"),
            `${endpoint.method} ${endpoint.pathTemplate}`,
          );
          void navigate(`/app/projects/${projectId}/endpoints/${endpoint.id}`);
        },
        onError: (error) => {
          if (!(error instanceof ApiError)) {
            return;
          }
          if (error.status === 409) {
            form.setError("pathTemplate", {
              type: "server",
              message: t("endpoints.create.routeTaken"),
            });
          }
          for (const { field, message } of error.fieldErrors) {
            if (field === "name" || field === "pathTemplate" || field === "description") {
              form.setError(field, { type: "server", message });
            }
          }
        },
      },
    );
  });

  const fieldError = (field: "name" | "pathTemplate" | "description") => {
    const message = form.formState.errors[field]?.message;
    if (!message) {
      return undefined;
    }
    if (message === "errors.required" || message === "errors.maxLength") {
      return t(message, { max: MAX_LENGTHS[field] });
    }
    return message === "endpoints.create.invalidPath" ? t(message) : message;
  };

  const error = create.error;
  const generalError =
    error instanceof ApiError && error.status !== 409 && error.fieldErrors.length === 0
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-4xl -translate-1/2 flex-col overflow-hidden rounded-2xl bg-surface shadow-overlay data-[state=open]:animate-pop-in">
        <form
          id="new-endpoint"
          noValidate
          onSubmit={(event) => void onSubmit(event)}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
                <span aria-hidden className="inline-flex gap-[3px]">
                  <span className="size-1 rounded-full bg-brand" />
                  <span className="size-1 rounded-full bg-brand/70" />
                  <span className="size-1 rounded-full bg-brand/40" />
                </span>
                {t("endpoints.create.label")}
              </span>
              <DialogPrimitive.Title className="text-2xl font-bold tracking-[-0.03em]">
                {t("endpoints.create.title")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="text-sm text-fg-muted">
                {t("endpoints.create.description")}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              className="-mt-1 -mr-2 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              aria-label={t("common.close")}
            >
              <IconClose className="size-4" />
            </DialogPrimitive.Close>
          </div>

          {generalError && <Alert tone="danger">{generalError}</Alert>}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            {/* The route. */}
            <div className="flex flex-col gap-5">
              <ColumnTitle>{t("endpoints.create.routeColumn")}</ColumnTitle>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">{t("endpoints.create.method")}</legend>
                <div className="flex flex-wrap gap-2">
                  {HTTP_METHODS.map((option) => {
                    const selected = option === method;
                    return (
                      <label
                        key={option}
                        className={cn(
                          "flex h-9 items-center rounded-xl border px-3.5 font-mono text-xs font-semibold transition-colors",
                          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                          selected
                            ? cn("border-transparent", METHOD_SOFT[option])
                            : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
                        )}
                      >
                        <input
                          type="radio"
                          value={option}
                          checked={selected}
                          onChange={() => form.setValue("method", option)}
                          className="sr-only"
                        />
                        {option}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <Field label={t("endpoints.create.path")} error={fieldError("pathTemplate")}>
                {(control) => (
                  <div className="flex h-11 items-center overflow-hidden rounded-xl border border-line bg-surface font-mono text-sm transition-colors focus-within:border-brand has-aria-invalid:border-danger">
                    <span className="flex h-full shrink-0 items-center border-r border-line bg-canvas px-3 text-fg-subtle">
                      /m/{publicId}
                    </span>
                    <input
                      {...control}
                      {...form.register("pathTemplate")}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="/pokemon/{id}"
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-fg outline-none placeholder:text-fg-subtle"
                    />
                  </div>
                )}
              </Field>

              <Field label={t("endpoints.create.name")} error={fieldError("name")}>
                {(control) => (
                  <Input
                    {...control}
                    {...form.register("name")}
                    placeholder={t("endpoints.create.namePlaceholder")}
                    autoComplete="off"
                    className="h-11 rounded-xl"
                  />
                )}
              </Field>

              <Field
                label={t("endpoints.create.descriptionLabel")}
                error={fieldError("description")}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    {...form.register("description")}
                    rows={2}
                    placeholder={t("editor.descriptionPlaceholder")}
                    className="min-h-0 resize-y rounded-xl"
                  />
                )}
              </Field>

              {/* Live preview of the route as clients will call it. */}
              <div className="flex items-center gap-3 rounded-xl bg-canvas px-4 py-3 font-mono text-xs">
                <span className={cn("rounded-md px-2 py-1 font-semibold", METHOD_SOFT[method])}>
                  {method}
                </span>
                <span className="min-w-0 truncate text-fg-muted">
                  /m/{publicId}
                  <PathTemplate path={pathTemplate || "/"} />
                </span>
              </div>
            </div>

            {/* Its basic settings. */}
            <div className="flex flex-col gap-5 md:border-l md:border-line md:pl-6">
              <ColumnTitle>{t("endpoints.create.settingsColumn")}</ColumnTitle>
              <Field label={t("editor.auth.label")}>
                {(control) => (
                  <Controller
                    control={form.control}
                    name="authMode"
                    render={({ field }) => (
                      <AuthModeSelect
                        id={control.id}
                        value={field.value}
                        onChange={field.onChange}
                        projectAuthType={projectAuthType}
                      />
                    )}
                  />
                )}
              </Field>
              <Field label={t("editor.expiry.label")}>
                {(control) => (
                  <Controller
                    control={form.control}
                    name="expiresAt"
                    render={({ field }) => (
                      <ExpiryField
                        id={control.id}
                        value={field.value}
                        onChange={field.onChange}
                        className="h-11"
                      />
                    )}
                  />
                )}
              </Field>
              <div className="flex flex-col gap-2">
                <span className="flex items-center gap-1.5 text-sm font-medium">
                  {t("endpoints.create.state")}
                  <HelpHint label={t("endpoints.create.stateHelpLabel")}>
                    {t("endpoints.create.stateHelp")}
                  </HelpHint>
                </span>
                <Controller
                  control={form.control}
                  name="enabled"
                  render={({ field }) => (
                    <label className="flex h-11 items-center gap-3 rounded-xl border border-line px-3.5 text-sm">
                      <Switch checked={field.value} onCheckedChange={field.onChange} />
                      <span className={field.value ? "font-medium text-fg" : "text-fg-muted"}>
                        {field.value ? t("editor.enabled") : t("editor.disabled")}
                      </span>
                    </label>
                  )}
                />
              </div>
            </div>
          </div>

          {authMode === "CUSTOM" && (
            <FormProvider {...form}>
              <CustomAuthFields name="new-endpoint-auth" />
            </FormProvider>
          )}
        </form>

        <div className="flex flex-col gap-3 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-xs text-fg-subtle">
            <IconInfo className="size-4 shrink-0" aria-hidden />
            {t("endpoints.create.hint")}
          </span>
          <div className="flex shrink-0 justify-end gap-2">
            <DialogPrimitive.Close className="h-10 rounded-xl border border-line px-4 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:bg-subtle">
              {t("common.cancel")}
            </DialogPrimitive.Close>
            <button
              type="submit"
              form="new-endpoint"
              disabled={create.isPending}
              className="group inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              <IconPlus
                className="size-4 transition-transform duration-300 group-hover:rotate-90"
                aria-hidden
              />
              {create.isPending ? t("endpoints.create.saving") : t("endpoints.create.submit")}
              <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </span>
            </button>
          </div>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
