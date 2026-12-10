import { useState, type ComponentType, type SVGProps } from "react";
import { useTranslation } from "react-i18next";

import {
  IconRepeat,
  IconServer,
  IconUpload,
  NavEndpoints,
  NavResources,
  NavScenarios,
  NavSettings,
  NavStreams,
  NavWebhooks,
} from "@/components/icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import { useImport, type ImportAction, type ImportItem, type ImportResponse } from "./api";
import type { PortableKind } from "./document";
import { Warnings } from "./Warnings";

const KIND_ICONS: Record<PortableKind, ComponentType<SVGProps<SVGSVGElement>>> = {
  project: NavSettings,
  resource: NavResources,
  endpoint: NavEndpoints,
  stream: NavStreams,
  webhook: NavWebhooks,
  scenario: NavScenarios,
  sequence: IconRepeat,
  connection: IconServer,
};

/** What a piece can do: a new one is created or left out; one that exists also replaced or copied. */
function choicesFor(item: ImportItem): readonly ImportAction[] {
  if (item.kind === "project") return ["REPLACE", "SKIP"];
  return item.conflict ? ["COPY", "REPLACE", "SKIP"] : ["CREATE", "SKIP"];
}

function PieceRow({
  item,
  action,
  onAction,
  result,
}: {
  item: ImportItem;
  action: ImportAction;
  onAction?: (action: ImportAction) => void;
  /** After importing: shows what happened instead of the choice. */
  result?: boolean;
}) {
  const { t } = useTranslation();
  const Icon = KIND_ICONS[item.kind];
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-subtle text-fg-muted">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-2 text-sm">
          <span className="truncate font-medium">
            {item.kind === "project" ? t("portability.import.settings") : item.name}
          </span>
          {item.conflict && item.kind !== "project" && !result && (
            <Badge tone="warning">{t("portability.import.exists")}</Badge>
          )}
        </p>
        <p className="truncate text-xs text-fg-subtle">
          {t(`portability.kinds.${item.kind}`)}
          {item.kind !== "project" && (
            <span className="ml-2 font-mono">
              {result && item.finalRef ? item.finalRef : item.ref}
            </span>
          )}
        </p>
        {item.error && <p className="mt-0.5 text-xs break-words text-danger">{item.error}</p>}
      </div>
      {result ? (
        <Badge tone={item.error ? "danger" : item.action === "SKIP" ? "neutral" : "success"} dot>
          {item.error
            ? t("portability.import.failedPiece")
            : t(`portability.import.done.${item.action}`)}
        </Badge>
      ) : (
        <Select
          size="sm"
          value={action}
          onValueChange={(next) => onAction?.(next)}
          aria-label={t("portability.import.actionFor", { name: item.name })}
          options={choicesFor(item).map((choice) => ({
            value: choice,
            label: t(`portability.import.actions.${choice}`),
          }))}
          className="w-44 shrink-0"
        />
      )}
    </li>
  );
}

/**
 * Imports a MockupAPI document, from a file or pasted: first what it holds and what would happen
 * to each piece, chosen one by one, then the outcome. Without a project id it creates a project.
 */
export function ImportDialog({
  projectId,
  open,
  onOpenChange,
  onImported,
}: {
  projectId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** After importing, such as to open the project created. */
  onImported?: (response: ImportResponse) => void;
}) {
  const { t } = useTranslation();
  const importer = useImport(projectId);
  const [content, setContent] = useState("");
  const [fileName, setFileName] = useState<string>();
  const [dragging, setDragging] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [plan, setPlan] = useState<ImportResponse>();
  const [actions, setActions] = useState<Record<string, ImportAction>>({});
  const [outcome, setOutcome] = useState<ImportResponse>();

  const reset = () => {
    setContent("");
    setFileName(undefined);
    setIssues([]);
    setPlan(undefined);
    setActions({});
    setOutcome(undefined);
  };
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) reset();
  };

  const read = (file: File) => {
    void file.text().then((text) => {
      setContent(text);
      setFileName(file.name);
      setIssues([]);
    });
  };

  const review = () =>
    importer.mutate(
      { content, preview: true, actions: {} },
      {
        onSuccess: (response) => {
          setPlan(response);
          setActions(Object.fromEntries(response.items.map((item) => [item.key, item.action])));
        },
        onError: (error) =>
          setIssues(
            error instanceof ApiError && error.fieldErrors.length > 0
              ? error.fieldErrors.map((issue) => `${issue.field}: ${issue.message}`)
              : [t("portability.import.unreadable")],
          ),
      },
    );

  const run = () =>
    importer.mutate(
      { content, preview: false, actions },
      {
        onSuccess: (response) => {
          onImported?.(response);
          const failed = response.items.some((item) => item.error);
          if (!failed && response.warnings.length === 0) {
            toast.success(
              t("portability.import.imported", {
                count: response.items.filter((item) => item.action !== "SKIP").length,
              }),
            );
            close(false);
            return;
          }
          setOutcome(response);
        },
        onError: () => toast.error(t("portability.import.failed")),
      },
    );

  const chosen = plan ? plan.items.filter((item) => actions[item.key] !== "SKIP").length : 0;
  const title = outcome
    ? t("portability.import.outcomeTitle")
    : projectId
      ? t("portability.import.title")
      : t("portability.import.projectTitle");

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        title={title}
        description={
          outcome || plan
            ? undefined
            : projectId
              ? t("portability.import.description")
              : t("portability.import.projectDescription")
        }
        className="max-w-xl"
        footer={
          outcome ? (
            <Button onClick={() => close(false)}>{t("common.close")}</Button>
          ) : plan ? (
            <>
              <Button variant="ghost" className="mr-auto" onClick={() => setPlan(undefined)}>
                {t("portability.import.back")}
              </Button>
              <Button disabled={chosen === 0 || importer.isPending} onClick={run}>
                {importer.isPending
                  ? t("portability.import.importing")
                  : t("portability.import.run", { count: chosen })}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => close(false)}>
                {t("common.cancel")}
              </Button>
              <Button disabled={!content.trim() || importer.isPending} onClick={review}>
                {t("portability.import.review")}
              </Button>
            </>
          )
        }
      >
        {outcome ? (
          <div className="flex flex-col gap-4">
            <ul className="flex flex-col divide-y divide-line">
              {outcome.items.map((item) => (
                <PieceRow key={item.key} item={item} action={item.action} result />
              ))}
            </ul>
            <Warnings warnings={outcome.warnings} />
          </div>
        ) : plan ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-fg-muted">
              {plan.projectName
                ? t("portability.import.summaryProject", {
                    name: plan.projectName,
                    count: plan.items.length,
                    format: plan.format,
                  })
                : t("portability.import.summary", {
                    count: plan.items.length,
                    format: plan.format,
                  })}
            </p>
            <ul className="flex flex-col divide-y divide-line">
              {plan.items.map((item) => (
                <PieceRow
                  key={item.key}
                  item={item}
                  action={actions[item.key] ?? item.action}
                  onAction={(action) =>
                    setActions((current) => ({ ...current, [item.key]: action }))
                  }
                />
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Dropping is a shortcut: the file input inside is the keyboard path. */}
            {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
            <label
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                const file = event.dataTransfer.files[0];
                if (file) read(file);
              }}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-4 py-7 text-center transition-colors",
                "has-focus-visible:outline-2 has-focus-visible:outline-brand",
                dragging
                  ? "border-brand bg-brand-soft/30"
                  : "border-line-strong hover:border-brand",
              )}
            >
              <IconUpload className="size-5 text-fg-subtle" aria-hidden />
              <span className="text-sm font-medium">
                {fileName ?? t("portability.import.drop")}
              </span>
              <span className="text-xs text-fg-subtle">{t("portability.import.formats")}</span>
              <input
                type="file"
                accept=".json,.yaml,.yml,application/json,application/yaml"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) read(file);
                  event.target.value = "";
                }}
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="import-content" className="text-sm font-medium">
                {t("portability.import.paste")}
              </label>
              <Textarea
                id="import-content"
                rows={6}
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  setFileName(undefined);
                  setIssues([]);
                }}
                placeholder={"mockupapi: 1\nkind: resource\nspec:\n  name: …"}
                className="font-mono text-xs"
                spellCheck={false}
              />
            </div>
            {issues.length > 0 && (
              <ul className="flex flex-col gap-1 rounded-xl bg-danger/10 px-3.5 py-3 text-xs text-danger">
                {issues.slice(0, 6).map((issue) => (
                  <li key={issue} className="font-mono break-words">
                    {issue}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
