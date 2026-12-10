import { useTranslation } from "react-i18next";

import { toast } from "@/components/ui/toast";

import { toSnippet, type SnippetFormat, type SnippetRequest } from "./request-snippet";

/** Copies a request as cURL or fetch and says so in a toast. */
export function useCopySnippet() {
  const { t } = useTranslation();
  return (format: SnippetFormat, request: SnippetRequest) => {
    void navigator.clipboard
      .writeText(toSnippet(format, request))
      .then(() =>
        toast.success(t(`endpoints.snippet.copied.${format}`), `${request.method} ${request.url}`),
      )
      .catch(() => toast.error(t("endpoints.snippet.copyFailed")));
  };
}
