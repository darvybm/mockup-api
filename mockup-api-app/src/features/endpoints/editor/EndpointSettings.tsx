import { useState } from "react";
import { useFormContext, useFormState, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconChevronDown, NavSettings } from "@/components/icons";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";

import { pathParams, type EndpointFormValues } from "./endpoint-form";
import { EndpointMeta } from "./EndpointMeta";

/**
 * The endpoint's settings, folded: one line with its name, authentication, expiry and path
 * parameters, and a button that unfolds the fields. Unfolds by itself when one has an error.
 */
export function EndpointSettings({
  projectAuthType,
  fieldError,
}: {
  projectAuthType: "NONE" | "API_KEY" | "BEARER" | "BASIC";
  fieldError: (path: "name" | "description" | "expiresAt") => string | undefined;
}) {
  const { t, i18n } = useTranslation();
  const { control } = useFormContext<EndpointFormValues>();
  const [name, authMode, auth, expiresAt, path] = useWatch({
    control,
    name: ["name", "authMode", "auth", "expiresAt", "pathTemplate"],
  });
  const { errors } = useFormState({ control, name: "auth" });
  const [open, setOpen] = useState(false);
  const hasError = Boolean(
    fieldError("name") ?? fieldError("description") ?? fieldError("expiresAt") ?? errors.auth,
  );
  const unfolded = open || hasError;
  const params = pathParams(path);

  const facts = [
    name || t("editor.untitled"),
    authMode === "NONE"
      ? t("editor.auth.none")
      : authMode === "CUSTOM"
        ? t("editor.auth.customOf", { type: t(`editor.auth.types.${auth.type}`) })
        : t("editor.auth.inherit", { type: t(`editor.auth.types.${projectAuthType}`) }),
    expiresAt
      ? t("endpoints.expires", { time: relativeTime(expiresAt, i18n.language) })
      : t("editor.expiry.none"),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {facts.map((fact, index) => (
          <span
            key={fact}
            className={cn(
              index === 0 ? "font-medium text-fg" : "border-l border-line pl-3 text-fg-subtle",
            )}
          >
            {fact}
          </span>
        ))}
        {params.map((param) => (
          <span
            key={param}
            className="rounded-lg bg-brand-soft/60 px-2 py-0.5 font-mono text-xs text-brand-soft-fg"
          >
            {`{${param}}`}
          </span>
        ))}
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={unfolded}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-sm text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <NavSettings className="size-4" aria-hidden />
          {t("editor.settings")}
          <IconChevronDown
            className={cn("size-4 transition-transform duration-200", unfolded && "rotate-180")}
            aria-hidden
          />
        </button>
      </div>
      {unfolded && (
        <div className="animate-pop-in border-t border-line pt-4">
          <EndpointMeta projectAuthType={projectAuthType} fieldError={fieldError} />
        </div>
      )}
    </div>
  );
}
