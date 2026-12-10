import { useFormContext, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { IconCode, IconTerminal } from "@/components/icons";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { mockBaseUrl } from "@/features/projects/api";

import {
  buildRequest,
  endpointAuth,
  type SnippetAuth,
  type SnippetFormat,
} from "../request-snippet";
import { useCopySnippet } from "../use-copy-snippet";
import type { EndpointFormValues } from "./endpoint-form";

const FORMATS = [
  ["curl", IconTerminal],
  ["fetch", IconCode],
] as const;

/**
 * Copies a request to this endpoint as cURL or fetch, built from what is on screen (saved or
 * not): a plain one, and one that meets the rules of the selected response.
 */
export function CopyRequestMenu({
  publicId,
  auth,
  selected,
}: {
  publicId: string;
  auth: SnippetAuth;
  selected: number;
}) {
  const { t } = useTranslation();
  const { control } = useFormContext<EndpointFormValues>();
  const [method, pathTemplate, authMode, endpointOwnAuth, responses] = useWatch({
    control,
    name: ["method", "pathTemplate", "authMode", "auth", "responses"],
  });
  const copy = useCopySnippet();
  const response = responses[selected];
  const conditional = response && !response.defaultResponse && response.rules.length > 0;
  const base = {
    baseUrl: mockBaseUrl(publicId),
    method,
    pathTemplate,
    auth: endpointAuth({ authMode, auth: endpointOwnAuth }, auth),
  };

  const items = (prefix: string, onPick: (format: SnippetFormat) => void) =>
    FORMATS.map(([format, Icon]) => (
      <DropdownMenuItem key={`${prefix}-${format}`} icon={<Icon />} onSelect={() => onPick(format)}>
        {t(`endpoints.snippet.as.${format}`)}
      </DropdownMenuItem>
    ));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("endpoints.snippet.copyAs")}
        title={t("endpoints.snippet.copyAs")}
        className="grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
      >
        <IconTerminal className="size-[18px]" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>{t("endpoints.snippet.basic")}</DropdownMenuLabel>
        {items("basic", (format) => copy(format, buildRequest(base)))}
        {conditional && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="truncate">
              {t("endpoints.snippet.triggers", {
                name: response.name || t("editor.untitled"),
              })}
            </DropdownMenuLabel>
            {items("rules", (format) =>
              copy(
                format,
                buildRequest({ ...base, rules: response.rules, matchMode: response.matchMode }),
              ),
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
