import { useState } from "react";
import { useTranslation } from "react-i18next";

import {
  IconDelete,
  IconEdit,
  IconMore,
  IconPlus,
  IconRefresh,
  IconServer,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import {
  useConnections,
  useDeleteConnection,
  useTestConnection,
  type Connection,
} from "@/features/connectors/api";
import { connectorOf } from "@/features/connectors/catalog";
import { ConnectionDialog } from "@/features/connectors/ConnectionDialog";
import { ConnectorLogo } from "@/features/connectors/ConnectorLogo";
import { ApiError } from "@/lib/api/api-error";

import { SettingsSection } from "./SettingsSection";

const STATUS_TONES = { OK: "success", ERROR: "danger", UNTESTED: "neutral" } as const;

export function ConnectionStatusBadge({ connection }: { connection: Connection }) {
  const { t } = useTranslation();
  return (
    <Badge tone={STATUS_TONES[connection.status]} dot>
      {t(`connectors.status.${connection.status}`)}
    </Badge>
  );
}

function ConnectionRow({
  connection,
  projectId,
  onEdit,
  onDelete,
}: {
  connection: Connection;
  projectId: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const test = useTestConnection(projectId);
  const connector = connectorOf(connection.kind);
  if (!connector) return null;

  return (
    <li className="group flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
        <ConnectorLogo connector={connector} color="hover" className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="truncate text-sm font-medium hover:underline"
          >
            {connection.name}
          </button>
          <ConnectionStatusBadge connection={connection} />
        </div>
        <p
          className="truncate text-xs text-fg-subtle"
          title={connection.status === "ERROR" ? (connection.lastError ?? undefined) : undefined}
        >
          {connection.status === "ERROR" && connection.lastError
            ? connection.lastError
            : connection.usedBy > 0
              ? t("connectors.usedBy", { service: connector.name, count: connection.usedBy })
              : connector.name}
        </p>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={test.isPending}
        onClick={() =>
          test.mutate(connection.id, {
            onSuccess: (outcome) =>
              outcome.ok
                ? toast.success(t("connectors.toasts.testOk"), outcome.message)
                : toast.error(t("connectors.toasts.testFailed"), outcome.message),
          })
        }
        className="hidden sm:inline-flex"
      >
        {test.isPending ? t("connectors.form.testing") : t("connectors.form.test")}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={t("connectors.menu", { name: connection.name })}
          className="grid size-8 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
        >
          <IconMore className="size-4" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem icon={<IconEdit />} onSelect={onEdit}>
            {t("connectors.edit")}
          </DropdownMenuItem>
          <DropdownMenuItem
            icon={<IconRefresh />}
            className="sm:hidden"
            onSelect={() => test.mutate(connection.id)}
          >
            {t("connectors.form.test")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem icon={<IconDelete />} tone="danger" onSelect={onDelete}>
            {t("connectors.delete")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/** The project's connections to outside services, which stream destinations send through. */
export function ConnectionsSection({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const connections = useConnections(projectId);
  const remove = useDeleteConnection(projectId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Connection>();
  const [deleting, setDeleting] = useState<Connection>();

  return (
    <SettingsSection
      id="connections"
      icon={IconServer}
      title={t("settings.sections.connections")}
      help={t("connectors.help")}
      aside={
        connections.data && connections.data.length > 0 ? (
          <Button variant="secondary" size="sm" onClick={() => setCreating(true)}>
            <IconPlus className="size-4" aria-hidden />
            {t("connectors.add")}
          </Button>
        ) : undefined
      }
    >
      {connections.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-10 rounded-xl" />
          <Skeleton className="h-10 rounded-xl" />
        </div>
      ) : connections.data && connections.data.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line">
          {connections.data.map((connection) => (
            <ConnectionRow
              key={connection.id}
              connection={connection}
              projectId={projectId}
              onEdit={() => setEditing(connection)}
              onDelete={() => setDeleting(connection)}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fg-muted">{t("connectors.empty")}</p>
          <Button variant="secondary" size="sm" onClick={() => setCreating(true)}>
            <IconPlus className="size-4" aria-hidden />
            {t("connectors.add")}
          </Button>
        </div>
      )}

      <ConnectionDialog projectId={projectId} open={creating} onOpenChange={setCreating} />
      <ConnectionDialog
        key={editing?.id}
        projectId={projectId}
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(undefined)}
        connection={editing}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)}>
        <DialogContent
          title={t("connectors.confirmDelete.title", { name: deleting?.name ?? "" })}
          description={
            deleting && deleting.usedBy > 0
              ? t("connectors.confirmDelete.inUse", { count: deleting.usedBy })
              : t("connectors.confirmDelete.description")
          }
          footer={
            <>
              <DialogClose asChild>
                <Button variant="ghost">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending || (deleting?.usedBy ?? 0) > 0}
                onClick={() =>
                  deleting &&
                  remove.mutate(deleting.id, {
                    onSuccess: () => {
                      toast.success(t("connectors.toasts.deleted"), deleting.name);
                      setDeleting(undefined);
                    },
                    onError: (error) =>
                      toast.error(
                        error instanceof ApiError
                          ? error.message
                          : t("connectors.toasts.deleteFailed"),
                      ),
                  })
                }
              >
                {t("connectors.delete")}
              </Button>
            </>
          }
        />
      </Dialog>
    </SettingsSection>
  );
}
