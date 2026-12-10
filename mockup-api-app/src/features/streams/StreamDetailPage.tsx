import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";

import {
  IconArrowLeft,
  IconClock,
  IconDownload,
  IconLink,
  IconMore,
  IconPulse,
  IconSave,
  IconSend,
  IllustrationSearch,
  NavResources,
  NavStreams,
  TabFields,
  TabSettings,
  TabSource,
  TabChaos,
} from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { CopyButton } from "@/components/ui/CopyButton";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/Tooltip";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { useProject } from "@/features/projects/api";
import { useResources } from "@/features/resources/api";
import { hasFieldErrors, trimFields } from "@/features/resources/resource-fields";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { ScenarioNotice } from "@/features/scenarios/ScenarioNotice";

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
import { EmitterTab } from "./EmitterTab";
import { ConnectionTab } from "./ConnectionTab";
import { DestinationsTab } from "./DestinationsTab";
import { RhythmTab } from "./RhythmTab";
import { SchemaTab } from "./SchemaTab";
import { SettingsTab } from "./SettingsTab";
import { settingsProblems } from "./stream-settings";
import { NUMBER, streamUrl } from "./stream-format";
import { chaosProblems } from "./stream-chaos";
import { brokenLinks } from "./source-links";
import { emitterProblems } from "./stream-emitter";
import { eventProblems, statesProblems } from "./stream-events";
import { rhythmProblems } from "./stream-rhythm";
import { RecordControl } from "./Recordings";
import { ReplayPlayer } from "./ReplayPlayer";
import { StopProgress } from "./StopProgress";
import { ControlButton } from "./TestControl";
import { ChannelChip, PauseButton, StatusLabel } from "./StreamParts";

const TABS = [
  "live",
  "schema",
  "emitter",
  "rhythm",
  "chaos",
  "connection",
  "destinations",
  "settings",
] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS = {
  live: IconPulse,
  emitter: TabSource,
  schema: TabFields,
  rhythm: IconClock,
  chaos: TabChaos,
  connection: IconLink,
  destinations: IconSend,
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
  emitter: stream.emitter,
  source: stream.source,
  fields: stream.fields,
  fieldStates: stream.fieldStates,
  notices: stream.notices,
  typeField: stream.typeField,
  eventName: stream.eventName,
  resourcePath: stream.resourcePath,
  resourceMode: stream.resourceMode,
  replay: stream.replay,
  chartField: stream.chartField,
  unit: stream.unit,
  eventsPerMinute: stream.eventsPerMinute,
  rhythm: stream.rhythm,
  chaos: stream.chaos,
  seed: stream.seed,
});

/** A schema as saved: a stream of its own fields reads no resource. */
const comparable = (schema: StreamSchema): StreamSchema => ({
  ...schema,
  ...(schema.source === "RESOURCE" ? {} : { resourcePath: null, resourceMode: null }),
  ...(schema.source === "REPLAY" ? {} : { replay: null }),
});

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
  const [exporting, setExporting] = useState(false);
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

  // What keeps the stream from being saved, tab by tab, in the order they are checked.
  const fields = trimFields(schema.fields);
  const notices = schema.notices.map((notice) => ({
    ...notice,
    name: notice.name.trim(),
    fields: trimFields(notice.fields),
  }));
  const ownFields = schema.source === "FIELDS";
  const checks: Array<{ tab: Tab; failing: boolean; message: string; always?: boolean }> = [
    {
      tab: "settings",
      failing: settingsProblems(schema).size > 0,
      message: t("streams.settings.fixBeforeSave"),
    },
    {
      tab: "schema",
      failing: ownFields
        ? fields.length === 0 || hasFieldErrors(fields)
        : schema.source === "REPLAY"
          ? schema.replay === null
          : schema.resourcePath === null,
      message: t("streams.schema.fixBeforeSave"),
    },
    {
      tab: "schema",
      // A link to something the source no longer has shows at once, wherever it was broken.
      always: true,
      failing:
        ownFields &&
        [fields, ...notices.map((notice) => notice.fields)].some(
          (list) => brokenLinks(list, schema.emitter).length > 0,
        ),
      message: t("streams.schema.brokenLinks"),
    },
    {
      tab: "schema",
      failing: eventProblems({ ...schema, fields, notices }).any,
      message: t("streams.notices.fixBeforeSave"),
    },
    {
      tab: "emitter",
      failing:
        ownFields &&
        (emitterProblems(schema.emitter, schema.entityCount).any ||
          statesProblems(schema.emitter).any),
      message: t("streams.emitter.fixBeforeSave"),
    },
    {
      tab: "rhythm",
      failing:
        rhythmProblems(schema.eventsPerMinute, schema.rhythm, ownFields ? schema.entityCount : 1)
          .size > 0,
      message: t("streams.rhythm.fixBeforeSave"),
    },
    {
      tab: "chaos",
      failing: chaosProblems(schema.chaos).size > 0,
      message: t("streams.chaos.fixBeforeSave"),
    },
  ];
  const hasProblem = (option: Tab) =>
    checks.some((check) => check.tab === option && check.failing && (showErrors || check.always));

  const save = () => {
    if (!dirty || saving) return;
    if (templateBlocking) {
      toast.error(t("resources.template.fixBeforeSave"));
      return;
    }
    setShowErrors(true);
    const failed = checks.find((check) => check.failing);
    if (failed) {
      toast.error(
        failed.message,
        failed.tab === tab ? undefined : (
          <button
            type="button"
            onClick={() => showTab(failed.tab)}
            className="font-medium text-brand-text hover:underline"
          >
            {t("streams.detail.goTo", { tab: t(`streams.detail.tabs.${failed.tab}`) })}
          </button>
        ),
      );
      return;
    }
    update.mutate(
      {
        ...schema,
        name: schema.name.trim(),
        fields,
        typeField: schema.typeField.trim(),
        eventName: schema.eventName.trim(),
        notices,
        unit: schema.unit?.trim() || null,
      },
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
  const publicId = project.data?.publicId ?? "";
  const url = publicId ? streamUrl(publicId, stream) : "";
  const Icon = isIconKey(stream.icon) ? ICONS[stream.icon] : NavStreams;

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-end justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
        <div className="flex min-w-0 flex-col gap-2">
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
          <RecordControl projectId={projectId} stream={stream} />
          <ControlButton
            projectId={projectId}
            stream={stream}
            onShowApi={() => {
              showTab("connection");
              // Once the panel has closed and freed the page scroll, down to the control endpoints.
              setTimeout(
                () =>
                  document.getElementById("control-api")?.scrollIntoView({ behavior: "smooth" }),
                350,
              );
            }}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("common.moreActions")}
              className="grid size-10 place-items-center rounded-xl text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
            >
              <IconMore className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => setExporting(true)}>
                <IconDownload className="size-4" aria-hidden />
                {t("portability.menuExport")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden className="mx-1 h-6 w-px bg-line max-sm:hidden" />
          {/* Only pending changes are worth a status; a saved page needs none. */}
          {dirty && (
            <Tooltip content={t("editor.unsaved")} side="bottom">
              <output
                aria-live="polite"
                aria-label={t("editor.unsaved")}
                // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip needs focus to be read
                tabIndex={0}
                className="grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-warning/40"
              >
                <span className="size-2 rounded-full bg-warning" />
              </output>
            </Tooltip>
          )}
          {/* Nothing to throw away until something changes. */}
          {dirty && (
            <Button
              variant="ghost"
              disabled={saving}
              onClick={() => {
                setSchema(schemaOf(stream));
                setShowErrors(false);
              }}
              className="rounded-xl"
            >
              {t("editor.discard")}
            </Button>
          )}
          <button
            type="button"
            onClick={save}
            disabled={saving || !dirty}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconSave className="size-4" aria-hidden />
            {saving ? t("editor.saving") : t("editor.save")}
            <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px] max-sm:hidden">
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

      {stream.source === "REPLAY" && stream.playback && (
        <ReplayPlayer projectId={projectId} stream={stream} playback={stream.playback} />
      )}

      {stream.run && stream.rhythm.stop && (
        <StopProgress projectId={projectId} stream={stream} run={stream.run} />
      )}

      <ScenarioNotice projectId={projectId} module="streams" streamId={stream.id} />

      {generalError && <Alert tone="danger">{generalError}</Alert>}

      <ExportDialog
        projectId={projectId}
        open={exporting}
        onOpenChange={setExporting}
        title={t("portability.export.title", { name: stream.name })}
        items={[{ kind: "stream", id: stream.id }]}
        asyncApi
      />

      <div
        role="tablist"
        className="relative scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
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
              {hasProblem(option) && (
                <span className="size-1.5 rounded-full bg-danger">
                  <span className="sr-only">{t("streams.detail.tabProblem")}</span>
                </span>
              )}
              {tab === option && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />
              )}
            </button>
          );
        })}
      </div>

      {(tab === "emitter" || tab === "schema" || tab === "destinations") && (
        <p className="-mb-2 max-w-3xl text-sm text-fg-muted">{t(`streams.detail.intro.${tab}`)}</p>
      )}

      {tab === "live" ? (
        <LiveTab stream={stream} onShowClients={() => showTab("connection")} />
      ) : tab === "connection" ? (
        <ConnectionTab projectId={projectId} stream={stream} />
      ) : tab === "destinations" ? (
        <DestinationsTab
          projectId={projectId}
          stream={stream}
          onShowClients={() => showTab("connection")}
        />
      ) : tab === "chaos" ? (
        <ChaosTab stream={stream} schema={schema} onChange={setSchema} showErrors={showErrors} />
      ) : tab === "emitter" ? (
        <EmitterTab
          onShowEvents={() => showTab("schema")}
          onBlockingChange={setTemplateBlocking}
          projectId={projectId}
          schema={schema}
          onChange={setSchema}
          showErrors={showErrors}
        />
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
                variant="danger"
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
              <Button variant="danger" onClick={() => blocker.proceed?.()}>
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
