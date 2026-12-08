import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";

import {
  IconArrowLeft,
  IconBolt,
  IconClock,
  IconLink,
  IconPulse,
  IconSave,
  IllustrationSearch,
  NavResources,
  NavStreams,
  TabFields,
  TabSettings,
} from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { useProject } from "@/features/projects/api";
import { useResources } from "@/features/resources/api";
import { hasFieldErrors, trimFields } from "@/features/resources/resource-fields";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import {
  streamKeys,
  useDeleteStream,
  useStream,
  useUpdateStreamSchema,
  type StreamDetail,
  type StreamSchema,
} from "./api";
import { LiveTab } from "./LiveTab";
import { ChaosTab } from "./ChaosTab";
import { ConnectionTab } from "./ConnectionTab";
import { RhythmTab } from "./RhythmTab";
import { SchemaTab } from "./SchemaTab";
import { SettingsTab } from "./SettingsTab";
import { settingsProblems } from "./stream-settings";
import { NUMBER, streamUrl } from "./stream-format";
import { chaosProblems } from "./stream-chaos";
import { rhythmProblems } from "./stream-rhythm";
import { ChannelChip, PauseButton, StatusLabel } from "./StreamParts";

const TABS = ["live", "schema", "rhythm", "chaos", "connection", "settings"] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS = {
  live: IconPulse,
  schema: TabFields,
  rhythm: IconClock,
  chaos: IconBolt,
  connection: IconLink,
  settings: TabSettings,
};

const pick = (value: string | null): Tab => TABS.find((tab) => tab === value) ?? "live";

/** What the tabs edit, as saved. */
const schemaOf = (stream: StreamDetail): StreamSchema => ({
  name: stream.name,
  icon: stream.icon,
  path: stream.path,
  channel: stream.channel,
  entityCount: stream.entityCount,
  source: stream.source,
  fields: stream.fields,
  resourcePath: stream.resourcePath,
  resourceMode: stream.resourceMode,
  chartField: stream.chartField,
  unit: stream.unit,
  eventsPerMinute: stream.eventsPerMinute,
  rhythm: stream.rhythm,
  chaos: stream.chaos,
});

/** A schema as saved: a stream of its own fields reads no resource. */
const comparable = (schema: StreamSchema): StreamSchema =>
  schema.source === "FIELDS" ? { ...schema, resourcePath: null, resourceMode: null } : schema;

/** The latest value of something, for listeners set up once. */
function useLatest<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** A stream's page: its header with the URL and pause button, and its tabs. */
function StreamView({ stream, projectId }: { stream: StreamDetail; projectId: string }) {
  const { t } = useTranslation();
  const project = useProject(projectId);
  const update = useUpdateStreamSchema(projectId, stream.id);
  const [schema, setSchema] = useState<StreamSchema>(() => schemaOf(stream));
  const [showErrors, setShowErrors] = useState(false);
  const [templateBlocking, setTemplateBlocking] = useState(false);
  // The path the server said another stream uses; the error goes once the path changes.
  const [takenPath, setTakenPath] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const remove = useDeleteStream(projectId, stream.id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [leaving] = useState(() => ({ current: false }));
  const listPath = `/app/projects/${projectId}/streams`;
  // A deleted stream is forgotten once its page is gone: earlier, the page would fetch it again.
  useEffect(
    () => () => {
      if (leaving.current) {
        queryClient.removeQueries({ queryKey: streamKeys.detail(projectId, stream.id) });
      }
    },
    [leaving, queryClient, projectId, stream.id],
  );
  const dirty = JSON.stringify(comparable(schema)) !== JSON.stringify(comparable(schemaOf(stream)));
  const saving = update.isPending;

  const save = () => {
    if (!dirty || saving) return;
    if (templateBlocking) {
      toast.error(t("resources.template.fixBeforeSave"));
      return;
    }
    setShowErrors(true);
    if (settingsProblems(schema).size > 0) {
      toast.error(t("streams.settings.fixBeforeSave"));
      return;
    }
    const fields = trimFields(schema.fields);
    const invalid =
      schema.source === "FIELDS"
        ? fields.length === 0 || hasFieldErrors(fields)
        : schema.resourcePath === null;
    if (invalid) {
      toast.error(t("streams.schema.fixBeforeSave"));
      return;
    }
    if (
      rhythmProblems(
        schema.eventsPerMinute,
        schema.rhythm,
        schema.source === "FIELDS" ? schema.entityCount : 1,
      ).size > 0
    ) {
      toast.error(t("streams.rhythm.fixBeforeSave"));
      return;
    }
    if (chaosProblems(schema.chaos).size > 0) {
      toast.error(t("streams.chaos.fixBeforeSave"));
      return;
    }
    update.mutate(
      { ...schema, name: schema.name.trim(), fields, unit: schema.unit?.trim() || null },
      {
        onSuccess: (saved) => {
          setSchema(schemaOf(saved));
          setShowErrors(false);
          toast.success(t("streams.detail.saved"), saved.path);
        },
        onError: (failure) => {
          if (failure instanceof ApiError && failure.status === 409) {
            setTakenPath(schema.path);
            toast.error(t("streams.create.pathTaken"));
          }
        },
      },
    );
  };

  // Ctrl/Cmd + S saves, as in the other editors.
  const saveRef = useLatest(save);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        saveRef.current();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [saveRef]);

  // Leaving with unsaved changes asks first.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !saving && !leaving.current && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const error = update.error;
  const generalError =
    error instanceof ApiError && error.status !== 409
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;
  const resource = useResources(projectId).data?.find(
    (candidate) => stream.resourcePath && candidate.basePath === stream.resourcePath,
  );
  const [params, setParams] = useSearchParams();
  const tab = pick(params.get("tab"));
  const showTab = (next: Tab) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === "live") updated.delete("tab");
        else updated.set("tab", next);
        return updated;
      },
      { replace: true },
    );
  const publicId = project.data?.publicId ?? "";
  const url = publicId ? streamUrl(publicId, stream) : "";
  const Icon = isIconKey(stream.icon) ? ICONS[stream.icon] : NavStreams;

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-end justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
        <div className="flex min-w-0 flex-col gap-2">
          <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
            <span aria-hidden className="inline-flex gap-[3px]">
              <span className="size-1 rounded-full bg-brand" />
              <span className="size-1 rounded-full bg-brand/70" />
              <span className="size-1 rounded-full bg-brand/40" />
            </span>
            {project.data?.name ?? "…"}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={listPath}
              className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
            >
              <IconArrowLeft className="size-4" aria-hidden />
              {t("nav.streams")}
            </Link>
            <span aria-hidden className="text-fg-subtle">
              /
            </span>
            <h1 className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
              <Icon className="size-5 text-fg-subtle" aria-hidden />
              {stream.name}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm text-fg-muted tabular-nums">
            <StatusLabel stream={stream} />
          </span>
          <PauseButton stream={stream} projectId={projectId} withLabel />
          <span aria-hidden className="mx-1 h-6 w-px bg-line" />
          <span
            className={cn(
              "flex items-center gap-2 text-sm",
              dirty ? "text-warning" : "text-fg-subtle",
            )}
          >
            <span className={cn("size-2 rounded-full", dirty ? "bg-warning" : "bg-success")} />
            {dirty ? t("editor.unsaved") : t("editor.saved")}
          </span>
          <Button
            variant="ghost"
            disabled={!dirty || saving}
            onClick={() => {
              setSchema(schemaOf(stream));
              setShowErrors(false);
            }}
            className="rounded-xl"
          >
            {t("editor.discard")}
          </Button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconSave className="size-4" aria-hidden />
            {saving ? t("editor.saving") : t("editor.save")}
            <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
              Ctrl S
            </span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-muted tabular-nums">
        {url && (
          <span className="flex min-w-0 items-center gap-2 font-mono">
            <ChannelChip stream={stream} />
            <span className="truncate">{url.replace(/^\w+:\/\//, "")}</span>
            <CopyButton value={url} label={t("streams.detail.copyUrl")} />
          </span>
        )}
        {stream.entityCount > 1 && (
          <span>{t("streams.entities", { count: stream.entityCount })}</span>
        )}
        <span>{t("streams.clients", { count: stream.clients })}</span>
        <span>{t("streams.detail.today", { value: NUMBER.format(stream.eventsToday) })}</span>
        {resource && (
          <Link
            to={`/app/projects/${projectId}/resources/${resource.id}`}
            className="inline-flex items-center gap-1.5 hover:text-fg"
          >
            <NavResources className="size-4 text-fg-subtle" aria-hidden />
            {t("streams.fromResource", { name: resource.name })}
          </Link>
        )}
      </div>

      {generalError && <Alert tone="danger">{generalError}</Alert>}

      <div
        role="tablist"
        className="scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
      >
        {TABS.map((option) => {
          const TabIcon = TAB_ICONS[option];
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={tab === option}
              onClick={() => showTab(option)}
              className={cn(
                "relative flex h-10 shrink-0 items-center gap-1.5 px-3 text-sm transition-colors",
                tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              <TabIcon className="size-4" aria-hidden />
              {t(`streams.detail.tabs.${option}`)}
              {tab === option && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />
              )}
            </button>
          );
        })}
      </div>

      {tab === "live" ? (
        <LiveTab stream={stream} onShowClients={() => showTab("connection")} />
      ) : tab === "connection" ? (
        <ConnectionTab projectId={projectId} stream={stream} />
      ) : tab === "chaos" ? (
        <ChaosTab stream={stream} schema={schema} onChange={setSchema} showErrors={showErrors} />
      ) : tab === "rhythm" ? (
        <RhythmTab schema={schema} onChange={setSchema} showErrors={showErrors} />
      ) : tab === "schema" ? (
        <SchemaTab
          projectId={projectId}
          stream={stream}
          schema={schema}
          onChange={setSchema}
          showErrors={showErrors}
          onBlockingChange={setTemplateBlocking}
        />
      ) : (
        <SettingsTab
          stream={stream}
          schema={schema}
          onChange={setSchema}
          showErrors={showErrors}
          pathTaken={takenPath !== null && takenPath === schema.path}
          onDelete={() => setConfirming(true)}
        />
      )}

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("streams.settings.deleteTitle", { name: stream.name })}
          description={t("streams.settings.deleteDescription", { count: stream.clients })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                className="bg-danger text-white hover:bg-danger/90"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () => {
                      leaving.current = true;
                      toast.success(t("streams.settings.deleted"), stream.path);
                      void navigate(listPath);
                    },
                  })
                }
              >
                {t("streams.settings.delete")}
              </Button>
            </>
          }
        />
      </Dialog>

      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <DialogContent
          title={t("resources.detail.leaveTitle")}
          description={t("resources.detail.leaveDescription")}
          footer={
            <>
              <Button variant="secondary" onClick={() => blocker.reset?.()}>
                {t("common.cancel")}
              </Button>
              <Button
                className="bg-danger text-white hover:bg-danger/90"
                onClick={() => blocker.proceed?.()}
              >
                {t("resources.detail.leave")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}

/** A stream's page: its header, live view and the tabs that set it up. */
export function StreamDetailPage() {
  const { t } = useTranslation();
  const { projectId = "", streamId = "" } = useParams();
  const stream = useStream(projectId, streamId);

  if (stream.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-10 w-80 rounded-lg" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  if (stream.isError && !(stream.error instanceof ApiError && stream.error.status === 404)) {
    return (
      <Alert tone="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {t("streams.loadError")}
          <Button variant="secondary" size="sm" onClick={() => void stream.refetch()}>
            {t("common.retry")}
          </Button>
        </span>
      </Alert>
    );
  }
  if (!stream.data) {
    return (
      <EmptyState
        icon={IllustrationSearch}
        title={t("streams.detail.notFoundTitle")}
        description={t("streams.detail.notFoundDescription")}
        action={
          <Link
            to={`/app/projects/${projectId}/streams`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("streams.detail.backToList")}
          </Link>
        }
      />
    );
  }
  return <StreamView key={stream.data.id} stream={stream.data} projectId={projectId} />;
}
