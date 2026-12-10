import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";

import {
  IconArrowLeft,
  IconDelete,
  IconDownload,
  IconMore,
  IconPlay,
  IconSave,
  IllustrationRocket,
  IllustrationSearch,
  NavEndpoints,
  TabData,
  TabFields,
  TabSettings,
  NavStreams,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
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
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { EMPTY_REQUEST, type ConsoleRequest } from "@/features/console/console-request";
import { mockBaseUrl, useProject } from "@/features/projects/api";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { NewStreamDialog } from "@/features/streams/NewStreamDialog";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { ScenarioNotice } from "@/features/scenarios/ScenarioNotice";

import {
  useDeleteResource,
  useResource,
  useResources,
  useUpdateResource,
  type ResourceDetail,
} from "./api";
import { DataTab } from "./DataTab";
import { EndpointsTab } from "./EndpointsTab";
import { FieldsEditor } from "./FieldsEditor";
import { SettingsTab } from "./SettingsTab";
import { hasFieldErrors, trimFields, type ResourceField } from "./resource-fields";
import type { ResourceOperation } from "./resource-routes";
import { metaOf, metaProblems, sameMeta, type ResourceMeta } from "./resource-settings";
import { RESOURCE_ICONS, resourceIconKeyFor } from "./resource-visuals";

const TABS = ["fields", "data", "endpoints", "settings"] as const;
type Tab = (typeof TABS)[number];
const TAB_ICONS = {
  fields: TabFields,
  data: TabData,
  endpoints: NavEndpoints,
  settings: TabSettings,
};

const pick = (value: string | null): Tab => TABS.find((tab) => tab === value) ?? "fields";

/** A resource, once loaded: its header with save actions and its tabs. */
function ResourceEditor({ resource, projectId }: { resource: ResourceDetail; projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const project = useProject(projectId);
  const siblings = (useResources(projectId).data ?? []).filter((item) => item.id !== resource.id);
  const update = useUpdateResource(projectId, resource.id);
  const remove = useDeleteResource(projectId);
  const [params, setParams] = useSearchParams();
  const tab = pick(params.get("tab"));
  const [fields, setFields] = useState<ResourceField[]>(resource.fields);
  const [meta, setMeta] = useState<ResourceMeta>(() => metaOf(resource));
  const setOperations = (operations: ResourceOperation[]) =>
    setMeta((current) => ({ ...current, operations }));
  const [showErrors, setShowErrors] = useState(false);
  const [templateBlocking, setTemplateBlocking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [exporting, setExporting] = useState(false);
  const dirty =
    JSON.stringify(fields) !== JSON.stringify(resource.fields) || !sameMeta(meta, metaOf(resource));
  const saving = update.isPending;
  const Icon = RESOURCE_ICONS[resourceIconKeyFor(resource)];
  const publicId = project.data?.publicId ?? "";
  const base = `/app/projects/${projectId}/resources`;

  const save = () => {
    if (templateBlocking) {
      toast.error(t("resources.template.fixBeforeSave"));
      return;
    }
    setShowErrors(true);
    if (hasFieldErrors(fields)) return;
    if (Object.values(metaProblems(meta, trimFields(fields))).some(Boolean)) {
      toast.error(t("resources.settings.fixBeforeSave"));
      return;
    }
    const trimmed = trimFields(fields);
    update.mutate(
      { ...meta, name: meta.name.trim(), fields: trimmed },
      {
        onSuccess: (saved) => {
          setFields(saved.fields);
          setMeta(metaOf(saved));
          setShowErrors(false);
          toast.success(t("resources.detail.saved"), saved.basePath);
        },
      },
    );
  };

  // Ctrl/Cmd + S saves, as in the endpoint editor.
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
      dirty && !saving && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const error = update.error;
  const generalError =
    error instanceof ApiError
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;

  const tryInConsole = () =>
    void navigate(`/app/projects/${projectId}/console`, {
      state: { request: { ...EMPTY_REQUEST, path: resource.basePath } satisfies ConsoleRequest },
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-end justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to={base}
              className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
            >
              <IconArrowLeft className="size-4" aria-hidden />
              {t("nav.resources")}
            </Link>
            <span aria-hidden className="text-fg-subtle">
              /
            </span>
            <h1 className="inline-flex items-center gap-2 text-xl font-bold tracking-tight">
              <Icon className="size-5 text-fg-subtle" aria-hidden />
              {resource.name}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Only pending changes are worth a status; a saved page needs none. */}
          {dirty && (
            <span className="flex items-center gap-2 text-sm text-warning">
              <span className="size-2 rounded-full bg-warning" />
              {t("editor.unsaved")}
            </span>
          )}
          <Button
            variant="ghost"
            disabled={!dirty || saving}
            onClick={() => {
              setFields(resource.fields);
              setMeta(metaOf(resource));
              setShowErrors(false);
            }}
            className="rounded-xl"
          >
            {t("editor.discard")}
          </Button>
          <Button variant="secondary" onClick={tryInConsole} className="gap-2 rounded-xl">
            <IconPlay className="size-4" aria-hidden />
            {t("resources.detail.try")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("resources.detail.more")}
              className="grid size-10 place-items-center rounded-xl text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
            >
              <IconMore className="size-5" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => setStreaming(true)}>
                <NavStreams className="size-4" aria-hidden />
                {t("resources.detail.createStream")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setExporting(true)}>
                <IconDownload className="size-4" aria-hidden />
                {t("portability.menuExport")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onSelect={() => setConfirming(true)}
                className="text-danger focus:text-danger"
              >
                <IconDelete className="size-4" aria-hidden />
                {t("resources.detail.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-fg-muted">
        {publicId && (
          <span className="flex min-w-0 items-center gap-1 font-mono">
            <span className="truncate">
              {`${mockBaseUrl(publicId)}${resource.basePath}`.replace(/^https?:\/\//, "")}
            </span>
            <CopyButton
              value={`${mockBaseUrl(publicId)}${resource.basePath}`}
              label={t("resources.detail.copyUrl")}
            />
          </span>
        )}
        <span className="tabular-nums">
          {t("resources.records", { count: resource.recordCount })}
        </span>
      </div>

      <ScenarioNotice projectId={projectId} module="resources" />

      {generalError && <Alert tone="danger">{generalError}</Alert>}

      <div
        role="tablist"
        className="scrollbar-none flex gap-1 overflow-x-auto overflow-y-hidden border-b border-line"
      >
        {TABS.map((option) => {
          const TabIcon = TAB_ICONS[option];
          const count =
            option === "fields"
              ? fields.length
              : option === "data"
                ? resource.recordCount
                : option === "endpoints"
                  ? meta.operations.length
                  : null;
          return (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={tab === option}
              onClick={() =>
                setParams(
                  (current) => {
                    const next = new URLSearchParams(current);
                    if (option === "fields") next.delete("tab");
                    else next.set("tab", option);
                    return next;
                  },
                  { replace: true },
                )
              }
              className={cn(
                "relative flex h-10 shrink-0 items-center gap-1.5 px-3 text-sm transition-colors",
                tab === option ? "font-medium text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              <TabIcon className="size-4" aria-hidden />
              {t(`resources.detail.tabs.${option}`)}
              {count !== null && (
                <span className="text-xs text-fg-subtle tabular-nums">{count}</span>
              )}
              {tab === option && (
                <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-brand" />
              )}
            </button>
          );
        })}
      </div>

      {tab === "fields" ? (
        <FieldsEditor
          fields={fields}
          onChange={setFields}
          idField={meta.idField}
          siblings={siblings}
          showErrors={showErrors}
          onBlockingChange={setTemplateBlocking}
        />
      ) : tab === "data" ? (
        <DataTab projectId={projectId} resource={resource} siblings={siblings} />
      ) : tab === "endpoints" ? (
        <EndpointsTab
          projectId={projectId}
          publicId={publicId}
          resource={resource}
          settings={project.data?.settings}
          operations={meta.operations}
          onChange={setOperations}
        />
      ) : tab === "settings" ? (
        <SettingsTab
          projectId={projectId}
          project={project.data}
          resource={resource}
          meta={meta}
          fields={fields}
          showErrors={showErrors}
          onChange={(patch) => setMeta((current) => ({ ...current, ...patch }))}
          onDelete={() => setConfirming(true)}
        />
      ) : (
        <EmptyState
          icon={IllustrationRocket}
          title={t("placeholder.title")}
          description={t("placeholder.description")}
        />
      )}

      <ExportDialog
        projectId={projectId}
        open={exporting}
        onOpenChange={setExporting}
        title={t("portability.export.title", { name: resource.name })}
        items={[{ kind: "resource", id: resource.id }]}
        withRecords
      />

      <Dialog open={streaming} onOpenChange={setStreaming}>
        {streaming && (
          <NewStreamDialog
            projectId={projectId}
            from={{ id: resource.id, name: resource.name, icon: resourceIconKeyFor(resource) }}
            onCreated={(stream) => {
              setStreaming(false);
              void navigate(`/app/projects/${projectId}/streams/${stream.id}`);
            }}
          />
        )}
      </Dialog>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent
          title={t("resources.detail.deleteTitle", { name: resource.name })}
          description={t("resources.detail.deleteDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(resource.id, {
                    onSuccess: () => {
                      toast.success(t("resources.detail.deleted"), resource.basePath);
                      void navigate(base);
                    },
                  })
                }
              >
                {t("resources.detail.delete")}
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

/** The latest value of something, for listeners set up once. */
function useLatest<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

/** A resource's page: its fields, data, endpoints and settings, each in a tab. */
export function ResourceDetailPage() {
  const { t } = useTranslation();
  const { projectId = "", resourceId = "" } = useParams();
  const resource = useResource(projectId, resourceId);

  if (resource.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-10 w-80 rounded-lg" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  }
  if (resource.error instanceof ApiError && resource.error.status === 404) {
    return (
      <EmptyState
        icon={IllustrationSearch}
        title={t("resources.detail.notFoundTitle")}
        description={t("resources.detail.notFoundDescription")}
        action={
          <Link
            to={`/app/projects/${projectId}/resources`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <IconArrowLeft className="size-4" aria-hidden />
            {t("resources.detail.backToList")}
          </Link>
        }
      />
    );
  }
  if (resource.isError) {
    return (
      <Alert tone="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {t("resources.detail.loadError")}
          <Button variant="secondary" size="sm" onClick={() => void resource.refetch()}>
            {t("common.retry")}
          </Button>
        </span>
      </Alert>
    );
  }
  return <ResourceEditor key={resource.data.id} resource={resource.data} projectId={projectId} />;
}
