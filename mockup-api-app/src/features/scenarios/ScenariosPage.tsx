import { useDeferredValue, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams, useSearchParams } from "react-router";

import { IconPlus, IllustrationSearch, NavScenarios } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { HelpHint } from "@/components/ui/HelpHint";
import { SearchInput } from "@/components/ui/SearchInput";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { ImportButton } from "@/features/portability/ImportButton";

import {
  useCreateScenario,
  PRESET_GROUPS,
  useDeleteScenario,
  useScenarios,
  useSetActiveScenario,
  useUpdateScenario,
  toUpdate,
  type Scenario,
} from "./api";
import { ActiveScenarioCard, ScenarioCard, type ScenarioIntent } from "./ScenarioCards";
import { NewScenarioDialog, RenameScenarioDialog } from "./ScenarioDialogs";
import { SequencesSection } from "./SequencesSection";

type Open = { intent: "rename" | "delete"; scenario: Scenario } | null;

/** The list gets a search once it is long enough to need one. */
const SEARCH_FROM = 6;

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * A project's scenarios: alternative data its requests can be served from, for the whole project
 * or for one request with a header, without touching the real records.
 */
export function ScenariosPage() {
  const { t } = useTranslation();
  const { projectId = "" } = useParams();
  const navigate = useNavigate();
  const scenarios = useScenarios(projectId);
  const create = useCreateScenario(projectId);
  const update = useUpdateScenario(projectId);
  const remove = useDeleteScenario(projectId);
  const setActive = useSetActiveScenario(projectId);
  // ?new=1 opens the new scenario dialog, and ?preset= picks what it starts from.
  const [params, setParams] = useSearchParams();
  const creating = params.get("new") === "1";
  const presetParam = params.get("preset");
  const initialPreset =
    PRESET_GROUPS.flatMap((group) => group.presets).find((preset) => preset === presetParam) ??
    null;
  const setCreating = (next: boolean) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next) updated.set("new", "1");
        else {
          updated.delete("new");
          updated.delete("preset");
        }
        return updated;
      },
      { replace: true },
    );
  const [open, setOpen] = useState<Open>(null);
  const [query, setQuery] = useState("");
  const search = normalize(useDeferredValue(query).trim());
  const close = () => setOpen(null);

  const all = scenarios.data ?? [];
  const active = all.find((scenario) => scenario.active);
  const rest = all.filter((scenario) => !scenario.active);
  const visible = rest.filter((scenario) =>
    normalize(`${scenario.name} ${scenario.slug}`).includes(search),
  );

  const onAction = (intent: ScenarioIntent, scenario: Scenario) => {
    if (intent !== "toggle") {
      setOpen({ intent, scenario });
      return;
    }
    const turningOff = scenario.active;
    setActive.mutate(turningOff ? null : scenario.id, {
      onSuccess: () =>
        turningOff
          ? toast.success(t("scenarios.toasts.deactivated"), t("scenarios.toasts.realData"))
          : toast.success(t("scenarios.toasts.activated"), scenario.name),
      onError: () => toast.error(t("scenarios.toasts.toggleFailed"), scenario.name),
    });
  };

  const newButton = (
    <button
      type="button"
      onClick={() => setCreating(true)}
      className="group/new inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand px-4 text-[15px] font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
    >
      <IconPlus
        className="size-[18px] transition-transform duration-300 group-hover/new:rotate-90"
        aria-hidden
      />
      {t("scenarios.new")}
    </button>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="relative">
        <div
          aria-hidden
          className="pointer-events-none absolute -inset-x-4 -top-6 -z-10 h-48 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_70%_100%_at_30%_0%,#000_10%,transparent_70%)] bg-size-[18px_18px] lg:-inset-x-6"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <span className="flex items-center gap-2">
            <h1 className="text-[32px] leading-tight font-bold tracking-[-0.03em]">
              {t("nav.scenarios")}
            </h1>
            <HelpHint label={t("scenarios.helpLabel")}>{t("scenarios.help")}</HelpHint>
          </span>
          <div className="flex items-center gap-2">
            <ImportButton projectId={projectId} />
            {all.length > 0 && newButton}
          </div>
        </div>
      </div>

      {scenarios.isPending ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : scenarios.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("scenarios.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void scenarios.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : all.length === 0 ? (
        <EmptyState
          icon={NavScenarios}
          title={t("scenarios.empty.title")}
          description={t("scenarios.empty.description")}
          action={newButton}
        />
      ) : (
        <>
          {active && (
            <ActiveScenarioCard
              scenario={active}
              projectId={projectId}
              pending={setActive.isPending}
              onAction={onAction}
            />
          )}
          {rest.length > 0 && (
            <section
              aria-labelledby={active ? "scenarios-saved" : undefined}
              aria-label={active ? undefined : t("nav.scenarios")}
              className="flex flex-col gap-3"
            >
              {/* The page title already names the list; a heading only splits it from the active one. */}
              {(active || rest.length >= SEARCH_FROM) && (
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 px-1">
                  {active ? (
                    <h2 id="scenarios-saved" className="text-[15px] font-semibold text-fg">
                      {t("scenarios.others")}
                    </h2>
                  ) : (
                    <span />
                  )}
                  {rest.length >= SEARCH_FROM && (
                    <SearchInput
                      value={query}
                      onChange={setQuery}
                      label={t("scenarios.search")}
                      className="min-w-0 flex-1 md:w-64 md:flex-none"
                    />
                  )}
                </div>
              )}
              {visible.length === 0 ? (
                <EmptyState icon={IllustrationSearch} title={t("scenarios.noResults")} />
              ) : (
                <ul className="flex flex-col gap-3">
                  {visible.map((scenario) => (
                    <li key={scenario.id}>
                      <ScenarioCard
                        scenario={scenario}
                        projectId={projectId}
                        pending={setActive.isPending}
                        onAction={onAction}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <SequencesSection projectId={projectId} scenarios={all} />
        </>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        {creating && (
          <NewScenarioDialog
            initialPreset={initialPreset}
            pending={create.isPending}
            onSubmit={(body, onError) =>
              create.mutate(body, {
                // A new scenario opens where it is set up.
                onSuccess: (scenario) =>
                  void navigate(`/app/projects/${projectId}/scenarios/${scenario.id}`),
                onError: (error) => {
                  if (!onError(error)) toast.error(t("scenarios.toasts.createFailed"), body.name);
                },
              })
            }
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "rename"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "rename" && (
          <RenameScenarioDialog
            initial={{ name: open.scenario.name, slug: open.scenario.slug }}
            pending={update.isPending}
            onSubmit={(values, onError) =>
              update.mutate(
                { id: open.scenario.id, body: { ...toUpdate(open.scenario), ...values } },
                {
                  onSuccess: () => {
                    close();
                    toast.success(t("scenarios.toasts.updated"), values.name);
                  },
                  onError: (error) => {
                    if (!onError(error)) {
                      toast.error(t("scenarios.toasts.updateFailed"), open.scenario.name);
                    }
                  },
                },
              )
            }
          />
        )}
      </Dialog>

      <Dialog open={open?.intent === "delete"} onOpenChange={(next) => !next && close()}>
        {open?.intent === "delete" && (
          <DialogContent
            title={t("scenarios.confirmDelete.title")}
            description={
              open.scenario.active
                ? t("scenarios.confirmDelete.active", { name: open.scenario.name })
                : t("scenarios.confirmDelete.description", { name: open.scenario.name })
            }
            footer={
              <>
                <DialogClose asChild>
                  <Button variant="secondary">{t("common.cancel")}</Button>
                </DialogClose>
                <Button
                  variant="danger"
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate(open.scenario.id, {
                      onSuccess: () => {
                        close();
                        toast.success(t("scenarios.toasts.deleted"), open.scenario.name);
                      },
                      onError: () =>
                        toast.error(t("scenarios.toasts.deleteFailed"), open.scenario.name),
                    })
                  }
                >
                  {t("scenarios.delete")}
                </Button>
              </>
            }
          />
        )}
      </Dialog>
    </div>
  );
}
