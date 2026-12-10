import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconDelete, IconEdit, IconMore, IconPlus, NavStreams } from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Skeleton } from "@/components/ui/Skeleton";
import { Sparkline } from "@/components/ui/Sparkline";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import {
  toDestinationRequest,
  useConnections,
  useDeleteDestination,
  useDestinations,
  useSaveDestination,
  type Connection,
  type Destination,
} from "@/features/connectors/api";
import { connectorOf } from "@/features/connectors/catalog";
import { ConnectorLogo } from "@/features/connectors/ConnectorLogo";
import { useProject } from "@/features/projects/api";

import type { StreamDetail } from "./api";
import { DestinationDialog } from "./DestinationDialog";
import { NUMBER, streamUrl } from "./stream-format";
import { ChannelChip } from "./StreamParts";

const STATUS_TONES = {
  SENDING: "success",
  PAUSED: "neutral",
  ERROR: "danger",
  IDLE: "neutral",
} as const;

const CARD = "flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5";

/** The stream's own clients: always there, the destination every stream has. */
function ClientsCard({
  stream,
  projectId,
  onShowClients,
}: {
  stream: StreamDetail;
  projectId: string;
  onShowClients: () => void;
}) {
  const { t } = useTranslation();
  const project = useProject(projectId);
  const url = project.data ? streamUrl(project.data.publicId, stream) : "";
  return (
    <li className={CARD}>
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
          <NavStreams className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {t("streams.destinations.clients.title")}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <ChannelChip stream={stream} />
            {t("streams.destinations.clients.always")}
          </p>
        </div>
      </div>
      <div className="flex min-w-0 items-center gap-1 rounded-lg bg-subtle py-1 pr-1 pl-3">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-fg-muted">{url}</code>
        {url && <CopyButton value={url} label={t("streams.detail.copyUrl")} />}
      </div>
      <div className="mt-auto flex items-center justify-between gap-3">
        <span className="text-sm text-fg-muted">
          {t("streams.clients", { count: stream.clients })}
        </span>
        <Button variant="ghost" size="sm" onClick={onShowClients}>
          {t("streams.destinations.clients.show")}
        </Button>
      </div>
    </li>
  );
}

function DestinationCard({
  destination,
  connection,
  projectId,
  streamId,
  onEdit,
  onDelete,
}: {
  destination: Destination;
  connection: Connection | undefined;
  projectId: string;
  streamId: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveDestination(projectId, streamId);
  const connector = connection ? connectorOf(connection.kind) : undefined;
  const sending = destination.status === "SENDING";

  return (
    <li className={CARD}>
      <div className="group flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle text-fg-muted">
          {connector && <ConnectorLogo connector={connector} color="hover" className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{connector?.name ?? connection?.kind}</p>
          <p className="truncate text-xs text-fg-subtle">{connection?.name}</p>
        </div>
        <Switch
          checked={destination.enabled}
          disabled={save.isPending}
          aria-label={t("streams.destinations.toggle", { target: destination.target })}
          onCheckedChange={(enabled) =>
            save.mutate({
              id: destination.id,
              body: { ...toDestinationRequest(destination), enabled },
            })
          }
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("streams.destinations.menu", { target: destination.target })}
            className="-mr-1.5 grid size-8 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
          >
            <IconMore className="size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem icon={<IconEdit />} onSelect={onEdit}>
              {t("streams.destinations.edit")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<IconDelete />} tone="danger" onSelect={onDelete}>
              {t("streams.destinations.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex min-w-0 items-center gap-2 rounded-lg bg-subtle px-3 py-2 text-xs">
        <span className="shrink-0 text-fg-subtle">
          {connector ? t(`connectors.targets.${connector.target}`) : ""}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-fg">{destination.target}</code>
        <span className="shrink-0 font-mono text-[10px] font-semibold text-fg-muted">
          {destination.format}
        </span>
      </div>

      {destination.status === "ERROR" && destination.lastError ? (
        <p className="truncate text-xs text-danger" title={destination.lastError}>
          {destination.lastError}
        </p>
      ) : null}

      <div className="mt-auto flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Badge tone={STATUS_TONES[destination.status]} dot className="self-start">
            {t(`streams.destinations.status.${destination.status}`)}
          </Badge>
          <span className="text-sm text-fg-muted tabular-nums">
            {t("streams.destinations.sent", { value: NUMBER.format(destination.sentCount) })}
          </span>
        </div>
        <Sparkline
          values={destination.sentPerMinute}
          labels={destination.sentPerMinute.map((_, index, all) =>
            t("streams.destinations.minutesAgo", { count: all.length - 1 - index }),
          )}
          formatValue={(value) =>
            t("streams.destinations.perMinute", { value: NUMBER.format(value) })
          }
          label={t("streams.destinations.sparkline")}
          width={112}
          muted={!sending}
        />
      </div>
    </li>
  );
}

/**
 * Where the stream's events go besides its clients: a card per destination with what it is
 * sending, plus the stream's own URL, which is always there.
 */
export function DestinationsTab({
  projectId,
  stream,
  onShowClients,
}: {
  projectId: string;
  stream: StreamDetail;
  onShowClients: () => void;
}) {
  const { t } = useTranslation();
  const destinations = useDestinations(projectId, stream.id);
  const connections = useConnections(projectId);
  const remove = useDeleteDestination(projectId, stream.id);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Destination>();
  const [deleting, setDeleting] = useState<Destination>();
  const connectionOf = (id: string) => connections.data?.find((connection) => connection.id === id);

  return (
    <div className="flex flex-col gap-4">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
        <ClientsCard stream={stream} projectId={projectId} onShowClients={onShowClients} />
        {destinations.isPending ? (
          <li>
            <Skeleton className="h-52 rounded-2xl" />
          </li>
        ) : (
          destinations.data?.map((destination) => (
            <DestinationCard
              key={destination.id}
              destination={destination}
              connection={connectionOf(destination.connectionId)}
              projectId={projectId}
              streamId={stream.id}
              onEdit={() => setEditing(destination)}
              onDelete={() => setDeleting(destination)}
            />
          ))
        )}
        <li>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex h-full min-h-52 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong p-5 text-center text-fg-muted transition-colors hover:border-brand hover:text-fg"
          >
            <IconPlus className="size-5" aria-hidden />
            <span className="text-sm font-medium">{t("streams.destinations.add")}</span>
            <span className="max-w-56 text-xs text-fg-subtle">
              {t("streams.destinations.addHint")}
            </span>
          </button>
        </li>
      </ul>

      <DestinationDialog
        projectId={projectId}
        stream={stream}
        open={adding}
        onOpenChange={setAdding}
      />
      <DestinationDialog
        key={editing?.id}
        projectId={projectId}
        stream={stream}
        open={Boolean(editing)}
        onOpenChange={(open) => !open && setEditing(undefined)}
        destination={editing}
      />

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(undefined)}>
        <DialogContent
          title={t("streams.destinations.confirmDelete.title", { target: deleting?.target ?? "" })}
          description={t("streams.destinations.confirmDelete.description")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="ghost">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() =>
                  deleting &&
                  remove.mutate(deleting.id, {
                    onSuccess: () => {
                      toast.success(t("streams.destinations.toasts.deleted"), deleting.target);
                      setDeleting(undefined);
                    },
                  })
                }
              >
                {t("streams.destinations.delete")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}
