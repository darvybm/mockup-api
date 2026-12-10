import { useTranslation } from "react-i18next";

import { NavStreams } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { DESTINATION_CARD, DestinationList } from "@/features/connectors/DestinationList";
import { useProject } from "@/features/projects/api";

import type { StreamDetail } from "./api";
import { streamUrl } from "./stream-format";
import { ChannelChip } from "./StreamParts";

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
    <li className={DESTINATION_CARD}>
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
  return (
    <DestinationList
      projectId={projectId}
      owner={{ kind: "stream", id: stream.id }}
      fields={stream.fields.map((field) => field.name)}
      addHint={t("streams.destinations.addHint")}
      className="md:grid-cols-2 xl:grid-cols-3"
      lead={<ClientsCard stream={stream} projectId={projectId} onShowClients={onShowClients} />}
    />
  );
}
