import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconDelete, IconEdit, IconMore, IconPlus } from "@/components/icons";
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
import { Sparkline } from "@/components/ui/Sparkline";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import {
  toDestinationRequest,
  useConnections,
  useDeleteDestination,
  useDestinations,
  useSaveDestination,
  type Connection,
  type Destination,
  type DestinationOwner,
} from "./api";
import { connectorOf } from "./catalog";
import { ConnectorLogo } from "./ConnectorLogo";
import { DestinationDialog } from "./DestinationDialog";

const STATUS_TONES = {
  SENDING: "success",
  PAUSED: "neutral",
  ERROR: "danger",
  IDLE: "neutral",
} as const;

const COUNT = new Intl.NumberFormat("es");

/** The look of every card in a list of destinations, the lead one included. */
export const DESTINATION_CARD =
  "flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5";
const CARD = DESTINATION_CARD;

function DestinationCard({
  destination,
  connection,
  projectId,
  owner,
  onEdit,
  onDelete,
}: {
  destination: Destination;
  connection: Connection | undefined;
  projectId: string;
  owner: DestinationOwner;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveDestination(projectId, owner);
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

      {destination.operations && destination.operations.length > 0 && (
        <p className="truncate text-xs text-fg-muted">
          {t("connectors.destinations.sends", {
            changes: destination.operations
              .map((change) => t(`connectors.destinations.change.${change}`).toLowerCase())
              .join(", "),
          })}
        </p>
      )}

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
            {t("streams.destinations.sent", { value: COUNT.format(destination.sentCount) })}
          </span>
        </div>
        <Sparkline
          values={destination.sentPerMinute}
          labels={destination.sentPerMinute.map((_, index, all) =>
            t("streams.destinations.minutesAgo", { count: all.length - 1 - index }),
          )}
          formatValue={(value) =>
            t("streams.destinations.perMinute", { value: COUNT.format(value) })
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
 * The destinations of a stream, a resource or a webhook: a card per destination with what it is
 * sending, a tile to add one, and the dialogs to edit and remove them. `lead` goes first, such as
 * a stream's own clients.
 */
export function DestinationList({
  projectId,
  owner,
  fields,
  lead,
  addHint,
  className,
}: {
  projectId: string;
  owner: DestinationOwner;
  /** Fields whose value can group what is sent, for services that partition. */
  fields: string[];
  lead?: ReactNode;
  addHint: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const destinations = useDestinations(projectId, owner);
  const connections = useConnections(projectId);
  const remove = useDeleteDestination(projectId, owner);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Destination>();
  const [deleting, setDeleting] = useState<Destination>();
  const connectionOf = (id: string) => connections.data?.find((connection) => connection.id === id);

  return (
    <>
      <ul className={cn("grid grid-cols-[minmax(0,1fr)] gap-4", className)}>
        {lead}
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
              owner={owner}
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
            <span className="max-w-56 text-xs text-fg-subtle">{addHint}</span>
          </button>
        </li>
      </ul>

      <DestinationDialog
        projectId={projectId}
        owner={owner}
        fields={fields}
        open={adding}
        onOpenChange={setAdding}
      />
      <DestinationDialog
        key={editing?.id}
        projectId={projectId}
        owner={owner}
        fields={fields}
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
    </>
  );
}
