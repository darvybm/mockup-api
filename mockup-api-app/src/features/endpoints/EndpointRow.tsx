import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import {
  IconCode,
  IconCopy,
  IconDelete,
  IconDownload,
  IconDuplicate,
  IconMore,
  IconPlay,
  IconTerminal,
} from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { mockBaseUrl } from "@/features/projects/api";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";

import {
  useDeleteEndpoint,
  useDuplicateEndpoint,
  useSetEndpointEnabled,
  type EndpointSummary,
} from "./api";
import { METHOD_SOFT } from "./endpoint-styles";
import { PathTemplate } from "./PathTemplate";
import { buildRequest, type SnippetAuth } from "./request-snippet";
import { useCopySnippet } from "./use-copy-snippet";
import type { EndpointUsage } from "./usage";
import { UsageTrend } from "./UsageTrend";

/**
 * One endpoint in the list: method, path and name, how many responses it has, when it expires,
 * and quick actions: a switch to turn it on or off, and copy, duplicate or delete.
 */
export function EndpointRow({
  endpoint,
  projectId,
  publicId,
  auth,
  usage,
  usageDays,
  expired,
}: {
  endpoint: EndpointSummary;
  projectId: string;
  publicId: string;
  /** The project's authentication, for the credentials in copied requests. */
  auth: SnippetAuth | undefined;
  expired: boolean;
  /** Requests over the last days, when there is a report. */
  usage?: EndpointUsage;
  usageDays: string[];
}) {
  const { t, i18n } = useTranslation();
  const setEnabled = useSetEndpointEnabled(projectId);
  const duplicate = useDuplicateEndpoint(projectId);
  const remove = useDeleteEndpoint(projectId);
  const copySnippet = useCopySnippet();
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const route = `${endpoint.method} ${endpoint.pathTemplate}`;
  const off = !endpoint.enabled || expired;

  return (
    <div className="group flex items-center gap-4 rounded-2xl bg-surface px-4 py-3.5 shadow-card transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover">
      <span
        className={cn(
          "w-16 shrink-0 rounded-md py-1 text-center font-mono text-[11px] font-semibold transition-opacity",
          METHOD_SOFT[endpoint.method],
          off && "opacity-50",
        )}
      >
        {endpoint.method}
      </span>

      <Link
        to={endpoint.id}
        className={cn(
          "flex min-w-0 flex-1 flex-col rounded-md transition-opacity hover:[&>span:first-child]:text-brand-text",
          off && "opacity-60",
        )}
      >
        <PathTemplate
          path={endpoint.pathTemplate}
          className="truncate font-mono text-sm text-fg transition-colors"
        />
        <span className="truncate text-xs text-fg-muted">{endpoint.name}</span>
      </Link>

      <div className="hidden shrink-0 items-center gap-2 md:flex">
        {expired ? (
          <span className="rounded-full bg-danger/10 px-2.5 py-1 text-xs font-medium text-danger">
            {t("endpoints.expiredBadge")}
          </span>
        ) : endpoint.expiresAt ? (
          <span className="rounded-full bg-warning/12 px-2.5 py-1 text-xs font-medium text-warning">
            {t("endpoints.expires", { time: relativeTime(endpoint.expiresAt, i18n.language) })}
          </span>
        ) : null}
        <span className="rounded-full border border-line px-2.5 py-1 text-xs text-fg-muted tabular-nums">
          {t("endpoints.responses", { count: endpoint.responseCount })}
        </span>
      </div>

      {usage && (
        <span className="hidden w-36 shrink-0 justify-end xl:flex">
          <UsageTrend usage={usage} days={usageDays} />
        </span>
      )}

      <span className="hidden w-28 shrink-0 text-right text-xs text-fg-subtle lg:block">
        {relativeTime(endpoint.updatedAt, i18n.language)}
      </span>

      <Switch
        checked={endpoint.enabled}
        onCheckedChange={(enabled) =>
          setEnabled.mutate(
            { id: endpoint.id, enabled },
            {
              onSuccess: () =>
                toast.success(
                  enabled ? t("endpoints.toasts.enabled") : t("endpoints.toasts.disabled"),
                  route,
                ),
              onError: () => toast.error(t("endpoints.toasts.toggleFailed"), route),
            },
          )
        }
        aria-label={t("endpoints.toggle", { route })}
      />

      {/* Live test: opens the editor with the test drawer. */}
      <Link
        to={`${endpoint.id}?test=1`}
        aria-label={t("endpoints.test", { route })}
        title={t("endpoints.testTitle")}
        className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-brand"
      >
        <IconPlay className="size-[18px]" aria-hidden />
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("endpoints.actions", { route })}
          className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle data-[state=open]:text-fg"
        >
          <IconMore className="size-5" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            icon={<IconCopy />}
            onSelect={() => {
              const url = `${mockBaseUrl(publicId)}${endpoint.pathTemplate}`;
              void navigator.clipboard
                .writeText(url)
                .then(() => toast.success(t("endpoints.toasts.copied"), url));
            }}
          >
            {t("endpoints.copyUrl")}
          </DropdownMenuItem>
          {(["curl", "fetch"] as const).map((format) => (
            <DropdownMenuItem
              key={format}
              icon={format === "curl" ? <IconTerminal /> : <IconCode />}
              onSelect={() =>
                copySnippet(
                  format,
                  buildRequest({
                    baseUrl: mockBaseUrl(publicId),
                    method: endpoint.method,
                    pathTemplate: endpoint.pathTemplate,
                    auth,
                  }),
                )
              }
            >
              {t(`endpoints.snippet.as.${format}`)}
            </DropdownMenuItem>
          ))}
          <DropdownMenuItem
            icon={<IconDuplicate />}
            onSelect={() =>
              duplicate.mutate(endpoint.id, {
                onSuccess: (copy) =>
                  toast.success(
                    t("endpoints.toasts.duplicated"),
                    `${copy.method} ${copy.pathTemplate}`,
                  ),
                onError: () => toast.error(t("endpoints.toasts.duplicateFailed"), route),
              })
            }
          >
            {t("endpoints.duplicate")}
          </DropdownMenuItem>
          <DropdownMenuItem icon={<IconDownload />} onSelect={() => setExporting(true)}>
            {t("portability.menuExport")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            tone="danger"
            icon={<IconDelete />}
            onSelect={() => setConfirming(true)}
          >
            {t("endpoints.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ExportDialog
        projectId={projectId}
        open={exporting}
        onOpenChange={setExporting}
        title={t("portability.export.title", { name: route })}
        items={[{ kind: "endpoint", id: endpoint.id }]}
      />

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("endpoints.confirmDelete.title")}
          description={t("endpoints.confirmDelete.description", { route })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(endpoint.id, {
                    onSuccess: () => {
                      setConfirming(false);
                      toast.success(t("endpoints.toasts.deleted"), route);
                    },
                    onError: () => toast.error(t("endpoints.toasts.deleteFailed"), route),
                  })
                }
              >
                {t("endpoints.confirmDelete.submit")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}
