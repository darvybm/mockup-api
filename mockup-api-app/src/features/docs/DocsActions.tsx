import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconChevronDown, IconDownload, IconLink } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { download } from "@/features/portability/api";
import { toAsyncApi } from "@/features/portability/asyncapi";
import {
  fileNameOf,
  serializeDocument,
  type PortableFormat,
} from "@/features/portability/document";

import { publicDocsUrl, useSetDocsSharing } from "./api";
import type { Docs } from "./docs-model";
import { toOpenApi } from "./openapi";

const FORMATS: readonly PortableFormat[] = ["YAML", "JSON"];

/** Downloads the API as OpenAPI (HTTP) or AsyncAPI (streams), in YAML or JSON. */
export function DocsDownloads({ docs, baseUrl }: { docs: Docs; baseUrl: string }) {
  const { t } = useTranslation();
  const save = (standard: "openapi" | "asyncapi", format: PortableFormat) => {
    const document =
      standard === "openapi"
        ? toOpenApi(docs, baseUrl)
        : toAsyncApi(
            docs.project,
            {
              host: globalThis.location.host,
              pathname: `/m/${docs.project.publicId}`,
              secure: globalThis.location.protocol === "https:",
            },
            docs.streams,
          );
    const filename = fileNameOf(docs.project.name, format, standard);
    download(filename, serializeDocument(document, format));
    toast.success(t("docs.downloads.downloaded"), filename);
  };
  const http = docs.resources.length + docs.endpoints.length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle">
        <IconDownload className="size-[18px]" aria-hidden />
        {t("docs.download")}
        <IconChevronDown className="size-4 text-fg-subtle" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {http && (
          <>
            <DropdownMenuLabel>
              {t("docs.downloads.openapi")}
              <span className="ml-1.5 font-normal text-fg-subtle">
                {t("docs.downloads.openapiHint")}
              </span>
            </DropdownMenuLabel>
            {FORMATS.map((format) => (
              <DropdownMenuItem key={`openapi-${format}`} onSelect={() => save("openapi", format)}>
                {format}
              </DropdownMenuItem>
            ))}
          </>
        )}
        {http && docs.streams.length > 0 && <DropdownMenuSeparator />}
        {docs.streams.length > 0 && (
          <>
            <DropdownMenuLabel>
              {t("docs.downloads.asyncapi")}
              <span className="ml-1.5 font-normal text-fg-subtle">
                {t("docs.downloads.asyncapiHint")}
              </span>
            </DropdownMenuLabel>
            {FORMATS.map((format) => (
              <DropdownMenuItem
                key={`asyncapi-${format}`}
                onSelect={() => save("asyncapi", format)}
              >
                {format}
              </DropdownMenuItem>
            ))}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shares the docs read-only with anyone who has the link, or stops sharing them. */
export function DocsShare({ projectId, docs }: { projectId: string; docs: Docs }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const sharing = useSetDocsSharing(projectId);
  const url = publicDocsUrl(docs.project.publicId);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-line-strong px-4 text-[15px] font-medium text-fg transition-colors hover:bg-subtle"
      >
        <IconLink className="size-[18px]" aria-hidden />
        {t("docs.share")}
        {docs.shared && <span aria-hidden className="size-1.5 rounded-full bg-success" />}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          title={t("docs.shareTitle")}
          description={t("docs.shareDescription")}
          footer={
            <DialogClose asChild>
              <Button variant="secondary">{t("common.close")}</Button>
            </DialogClose>
          }
        >
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="docs-shared" className="text-sm font-medium">
                {t("docs.shareSwitch")}
              </label>
              <Switch
                id="docs-shared"
                checked={docs.shared}
                disabled={sharing.isPending}
                onCheckedChange={(shared) =>
                  sharing.mutate(shared, {
                    onSuccess: () => toast.success(t(shared ? "docs.sharedOn" : "docs.sharedOff")),
                  })
                }
              />
            </div>
            {docs.shared && (
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">{t("docs.link")}</span>
                <div className="flex min-w-0 items-center gap-1 rounded-lg bg-subtle py-1 pr-1 pl-3">
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-mono text-sm text-fg-muted hover:text-fg hover:underline"
                  >
                    {url}
                  </a>
                  <CopyButton value={url} label={t("docs.copyLink")} />
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
