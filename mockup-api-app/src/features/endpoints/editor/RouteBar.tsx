import { Controller, useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconChevronDown } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Switch } from "@/components/ui/Switch";
import { cn } from "@/lib/cn";

import { HTTP_METHODS } from "../api";
import { METHOD_SOFT } from "../endpoint-styles";
import type { EndpointFormValues } from "./endpoint-form";

/**
 * The route being edited, large: method menu, path after the project's mock prefix (with its
 * parameters highlighted beneath), and the on/off switch.
 */
export function RouteBar({ publicId, error }: { publicId: string; error: string | undefined }) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<EndpointFormValues>();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("endpoints.create.method")}
                className={cn(
                  "inline-flex h-11 items-center gap-2 rounded-xl px-4 font-mono text-sm font-semibold transition-colors",
                  METHOD_SOFT[field.value],
                )}
              >
                {field.value}
                <IconChevronDown className="size-4 opacity-70" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="min-w-36">
                {HTTP_METHODS.map((option) => (
                  <DropdownMenuItem
                    key={option}
                    onSelect={() => field.onChange(option)}
                    className={cn(
                      "font-mono text-xs font-semibold",
                      option === field.value && METHOD_SOFT[option],
                    )}
                  >
                    {option}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        />

        <label
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center overflow-hidden rounded-xl border bg-surface font-mono text-[15px] transition-colors focus-within:border-brand",
            error ? "border-danger" : "border-line",
          )}
        >
          <span className="flex h-full shrink-0 items-center pl-4 text-fg-subtle">
            /m/{publicId}
          </span>
          <input
            {...register("pathTemplate")}
            aria-label={t("endpoints.create.path")}
            aria-invalid={Boolean(error)}
            spellCheck={false}
            autoComplete="off"
            placeholder="/pokemon/{id}"
            className="h-full min-w-0 flex-1 bg-transparent pr-4 text-fg outline-none placeholder:text-fg-subtle"
          />
        </label>

        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <label className="flex h-11 items-center gap-2.5 rounded-xl border border-line px-4 text-sm">
              <Switch checked={field.value} onCheckedChange={field.onChange} />
              <span className={field.value ? "font-medium text-fg" : "text-fg-muted"}>
                {field.value ? t("editor.enabled") : t("editor.disabled")}
              </span>
            </label>
          )}
        />
      </div>

      {error && <p className="px-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
