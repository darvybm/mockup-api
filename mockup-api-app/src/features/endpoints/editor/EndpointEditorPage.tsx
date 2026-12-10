import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  FormProvider,
  get,
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
} from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from "react-router";

import { IconArrowLeft, IconDownload, IconMore, IconPlay, IconSave } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { ExportDialog } from "@/features/portability/ExportDialog";
import { useProject } from "@/features/projects/api";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { ScenarioNotice } from "@/features/scenarios/ScenarioNotice";

import { useCreateEndpoint, useEndpoint, useUpdateEndpoint } from "../api";
import type { SnippetAuth } from "../request-snippet";
import { CopyRequestMenu } from "./CopyRequestMenu";
import {
  emptyEndpoint,
  endpointFormSchema,
  formPathOf,
  fromDetail,
  LIMITS,
  toRequest,
  type EndpointFormValues,
} from "./endpoint-form";
import { EndpointSettings } from "./EndpointSettings";
import { EndpointSwitcher } from "./EndpointSwitcher";
import { ResponseEditor } from "./ResponseEditor";
import { duplicateResponse } from "./response-templates";
import { TestDrawer } from "./TestDrawer";
import { UsageStrip } from "./UsageStrip";
import { useProjectUsage } from "../usage";
import { ResponseTabs } from "./ResponseTabs";
import { RouteBar } from "./RouteBar";

const TRANSLATED = new Set([
  "errors.required",
  "errors.maxLength",
  "endpoints.create.invalidPath",
  "editor.errors.regex",
  "editor.errors.jsonPath",
  "editor.errors.delay",
  "editor.errors.json",
  "editor.errors.noRules",
]);

/** Creating (/endpoints/new) or editing (/endpoints/:endpointId) an endpoint, on one page. */
export function EndpointEditorPage() {
  const { t } = useTranslation();
  const { projectId = "", endpointId } = useParams();
  const project = useProject(projectId);
  const endpoint = useEndpoint(projectId, endpointId);

  if (!project.data || (endpointId && endpoint.isPending)) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    );
  }
  if (endpointId && endpoint.isError) {
    return <Alert tone="danger">{t("editor.loadError")}</Alert>;
  }

  const initial = endpoint.data
    ? fromDetail(endpoint.data)
    : emptyEndpoint(t("endpoints.create.defaultResponse"));

  return (
    <EndpointForm
      // A fresh form for each endpoint, so switching endpoints never mixes their values.
      key={endpointId ?? "new"}
      projectId={projectId}
      endpointId={endpointId}
      publicId={project.data.publicId}
      projectAuth={project.data.auth}
      projectSettings={project.data.settings}
      initial={initial}
    />
  );
}

function EndpointForm({
  projectId,
  endpointId,
  publicId,
  projectAuth,
  projectSettings,
  initial,
}: {
  projectId: string;
  endpointId: string | undefined;
  publicId: string;
  projectAuth: SnippetAuth;
  projectSettings: { errorFormat: "PROBLEM_DETAILS" | "SIMPLE"; defaultDelayMs: number };
  initial: EndpointFormValues;
}) {
  const { t } = useTranslation();
  const projectAuthType = projectAuth.type;
  const navigate = useNavigate();
  const create = useCreateEndpoint(projectId);
  const update = useUpdateEndpoint(projectId, endpointId ?? "");
  const saving = create.isPending || update.isPending;
  const form = useForm<EndpointFormValues>({
    resolver: zodResolver(endpointFormSchema),
    defaultValues: initial,
    reValidateMode: "onChange",
  });
  const responses = useFieldArray({ control: form.control, name: "responses" });
  const [selected, setSelected] = useState(0);
  const [exporting, setExporting] = useState(false);
  // The live test drawer lives in the URL (?test=1), so the list can open it directly.
  const [searchParams, setSearchParams] = useSearchParams();
  const testing = searchParams.get("test") === "1";
  const setTesting = (open: boolean) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (open) next.set("test", "1");
        else next.delete("test");
        return next;
      },
      { replace: true },
    );
  const [generalError, setGeneralError] = useState<string>();
  const { errors, isDirty } = form.formState;
  const base = `/app/projects/${projectId}/endpoints`;
  // Set right after saving, so the redirect to the saved endpoint is not taken for leaving.
  const justSaved = useRef(false);

  const errorOf = (path: string): string | undefined => {
    const message: unknown = get(errors, `${path}.message`) ?? get(errors, `${path}.root.message`);
    if (typeof message !== "string" || message === "") return undefined;
    if (!TRANSLATED.has(message)) return message;
    // Only these messages are translation keys; maxLength takes the limit when it has one.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return t(message as "errors.required");
  };

  const invalidResponses = new Set(
    Array.isArray(errors.responses)
      ? errors.responses.flatMap((error, index) => (error ? [index] : []))
      : [],
  );

  const onInvalid = (invalid: FieldErrors<EndpointFormValues>) => {
    const first = Array.isArray(invalid.responses) ? invalid.responses.findIndex(Boolean) : -1;
    if (first >= 0) setSelected(first);
    toast.error(t("editor.toasts.invalid"));
  };

  const onSubmit = form.handleSubmit((values) => {
    setGeneralError(undefined);
    const handlers = {
      onError: (error: Error) => {
        if (!(error instanceof ApiError)) return;
        if (error.status === 409) {
          form.setError("pathTemplate", {
            type: "server",
            message: t("endpoints.create.routeTaken"),
          });
          return;
        }
        if (error.fieldErrors.length > 0) {
          for (const { field, message } of error.fieldErrors) {
            // Server paths ("responses[0].body") match the form's ("responses.0.body").
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion
            form.setError(formPathOf(field) as "name", { type: "server", message });
          }
          toast.error(t("editor.toasts.invalid"));
          return;
        }
        setGeneralError(
          error.is(NETWORK_ERROR) ? t("errors.network") : (error.detail ?? t("errors.unexpected")),
        );
      },
    };
    const body = toRequest(values);
    if (endpointId) {
      update.mutate(body, {
        ...handlers,
        onSuccess: (saved) => {
          form.reset(fromDetail(saved));
          toast.success(t("editor.toasts.saved"), `${saved.method} ${saved.pathTemplate}`);
        },
      });
    } else {
      create.mutate(body, {
        ...handlers,
        onSuccess: (saved) => {
          form.reset(fromDetail(saved));
          toast.success(t("endpoints.create.created"), `${saved.method} ${saved.pathTemplate}`);
          justSaved.current = true;
          void navigate(`${base}/${saved.id}`, { replace: true });
        },
      });
    }
  }, onInvalid);

  // Ctrl+S (or Cmd+S) saves; the browser's own "save page" is not useful here.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void onSubmit();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, []);

  // Leaving with unsaved changes asks first: inside the app (blocker) and when closing the tab.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty &&
      !saving &&
      !justSaved.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  const values = useWatch({ control: form.control, name: "responses" });
  const usage = useProjectUsage(projectId);
  const endpointUsage = endpointId ? usage.data?.byEndpoint.get(endpointId) : undefined;
  const current = Math.min(selected, values.length - 1);
  const conditionalCount = values.filter((response) => !response.defaultResponse).length;
  const priority = values
    .slice(0, current + 1)
    .filter((response) => !response.defaultResponse).length;

  return (
    <FormProvider {...form}>
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-5">
        <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-end justify-between gap-3 bg-canvas/85 px-4 py-3 backdrop-blur-md lg:-mx-6 lg:px-6">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to={base}
                className="inline-flex items-center gap-1.5 text-sm text-fg-muted transition-colors hover:text-fg"
              >
                <IconArrowLeft className="size-4" aria-hidden />
                {t("endpoints.title")}
              </Link>
              <span aria-hidden className="text-fg-subtle">
                /
              </span>
              {endpointId ? (
                <EndpointSwitcher projectId={projectId} endpointId={endpointId} />
              ) : (
                <h1 className="text-xl font-bold tracking-tight">{t("editor.newTitle")}</h1>
              )}
            </div>
          </div>
          {/* Save actions, kept at hand: this row stays on top while scrolling. */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Only pending changes are worth a status; a saved page needs none. */}
            {isDirty && (
              <span className="flex items-center gap-2 text-sm text-warning">
                <span className="size-2 rounded-full bg-warning" />
                {t("editor.unsaved")}
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                disabled={!isDirty || saving}
                onClick={() => form.reset()}
                className="rounded-xl"
              >
                {t("editor.discard")}
              </Button>
              <CopyRequestMenu publicId={publicId} auth={projectAuth} selected={current} />
              <Button
                variant="secondary"
                disabled={!endpointId}
                onClick={() => setTesting(true)}
                className="gap-2 rounded-xl"
              >
                <IconPlay className="size-4" aria-hidden />
                {t("editor.test.open")}
              </Button>
              {endpointId && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={t("common.moreActions")}
                    className="grid size-10 place-items-center rounded-xl text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
                  >
                    <IconMore className="size-5" aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem icon={<IconDownload />} onSelect={() => setExporting(true)}>
                      {t("portability.menuExport")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
              >
                <IconSave className="size-4" aria-hidden />
                {saving
                  ? t("editor.saving")
                  : endpointId
                    ? t("editor.save")
                    : t("endpoints.create.submit")}
                <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl S
                </span>
              </button>
            </div>
          </div>
        </div>

        {endpointId && (
          <ScenarioNotice
            projectId={projectId}
            module="endpoints"
            endpointId={endpointId}
            responseName={(id) => values.find((response) => response.uid === id)?.name}
          />
        )}

        {generalError && <Alert tone="danger">{generalError}</Alert>}

        <div className="flex flex-col gap-4 rounded-2xl bg-surface p-4 shadow-card">
          <RouteBar publicId={publicId} error={errorOf("pathTemplate")} />
          <EndpointSettings
            projectAuthType={projectAuthType}
            fieldError={(path) => errorOf(path)}
          />
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1">
            <h2 className="text-sm font-semibold">{t("editor.responses")}</h2>
            {endpointId && (
              <UsageStrip
                usage={endpointUsage}
                days={usage.data?.days ?? []}
                loading={usage.isPending}
              />
            )}
          </div>
          <ResponseTabs
            responses={responses}
            selected={current}
            onSelect={setSelected}
            invalid={invalidResponses}
            usage={endpointUsage}
          />
          <ResponseEditor
            key={responses.fields[current]?.id}
            index={current}
            priority={priority}
            conditionalCount={conditionalCount}
            onRemove={() => {
              responses.remove(current);
              setSelected(Math.max(0, current - 1));
            }}
            onDuplicate={() => {
              const original = values[current];
              if (!original || values.length >= LIMITS.responses) return;
              const at = original.defaultResponse ? 1 : current + 1;
              responses.insert(
                at,
                duplicateResponse(
                  original,
                  t("editor.copyOf", { name: original.name || t("editor.untitled") }),
                ),
              );
              setSelected(at);
            }}
            onMove={(to) => {
              if (to < 1 || to >= values.length) return;
              responses.move(current, to);
              setSelected(to);
            }}
            errorOf={errorOf}
          />
        </div>
      </form>

      {endpointId && (
        <ExportDialog
          projectId={projectId}
          open={exporting}
          onOpenChange={setExporting}
          title={t("portability.export.title", {
            name: `${initial.method} ${initial.pathTemplate}`,
          })}
          items={[{ kind: "endpoint", id: endpointId }]}
        />
      )}
      {endpointId && (
        <TestDrawer
          open={testing}
          onOpenChange={setTesting}
          runtime={{
            auth: projectAuth,
            errorFormat: projectSettings.errorFormat,
            defaultDelayMs: projectSettings.defaultDelayMs,
          }}
          basePath={`/m/${publicId}`}
          onShowResponse={(index) => {
            setSelected(index);
            setTesting(false);
          }}
        />
      )}

      <Dialog
        open={blocker.state === "blocked"}
        onOpenChange={(open) => !open && blocker.reset?.()}
      >
        <DialogContent
          title={t("editor.leave.title")}
          description={t("editor.leave.description")}
          footer={
            <>
              <Button variant="secondary" onClick={() => blocker.reset?.()}>
                {t("editor.leave.stay")}
              </Button>
              <Button variant="danger" onClick={() => blocker.proceed?.()}>
                {t("editor.leave.leave")}
              </Button>
            </>
          }
        />
      </Dialog>
    </FormProvider>
  );
}
