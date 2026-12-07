import { useId, useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconDelete, IconKey, IconWarning, TabBehavior } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { IconPicker } from "@/features/projects/AppearancePickers";
import type { Project } from "@/features/projects/api";
import { SettingRow } from "@/features/settings/SettingsSection";
import { cn } from "@/lib/cn";

import { useReplaceRecords, type ResourceDetail } from "./api";
import type { ResourceField } from "./resource-fields";
import {
  MAX_DELAY_MS,
  MAX_PAGE_SIZE,
  idCandidates,
  metaProblems,
  type ResourceMeta,
} from "./resource-settings";
import { RESOURCE_ICONS, resourceIconKeyFor } from "./resource-visuals";

/** Select value while no field identifies records: a select cannot hold an empty one. */
const NO_ID = "__none__";

/**
 * A group of settings: its title and what it is for on the left, its card on the right, with the
 * rows of the project settings.
 */
function Section({
  id,
  icon: Icon,
  title,
  description,
  tone = "default",
  children,
}: {
  id: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  title: string;
  description: string;
  tone?: "default" | "danger";
  children: ReactNode;
}) {
  const danger = tone === "danger";
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="grid gap-4 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10"
    >
      <div className="flex flex-col gap-1.5 md:pt-5">
        <h2
          id={`${id}-title`}
          className={cn(
            "flex items-center gap-2.5 text-[15px] font-semibold",
            danger && "text-danger",
          )}
        >
          <Icon
            aria-hidden
            className={cn("size-5 shrink-0", danger ? "text-danger" : "text-fg-muted")}
          />
          {title}
        </h2>
        <p className="text-sm leading-relaxed text-fg-muted">{description}</p>
      </div>
      <div
        className={cn(
          "min-w-0 rounded-2xl border bg-surface px-6 py-5 shadow-card",
          danger ? "border-danger/35" : "border-line",
        )}
      >
        {children}
      </div>
    </section>
  );
}

const Row = SettingRow;

/** A number input with a unit on the right. */
function NumberInput({
  id,
  value,
  onChange,
  min,
  max,
  unit,
  invalid,
  step = 1,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  unit?: string;
  invalid: boolean;
  step?: number;
}) {
  return (
    <div className="relative">
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={Number.isNaN(value) ? "" : value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        aria-invalid={invalid}
        className={cn("tabular-nums", unit && "pr-12")}
      />
      {unit && (
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-fg-subtle">
          {unit}
        </span>
      )}
    </div>
  );
}

const Problem = ({ children }: { children: string }) => (
  <p className="mt-1.5 text-xs text-danger">{children}</p>
);

export function SettingsTab({
  projectId,
  project,
  resource,
  meta,
  fields,
  showErrors,
  onChange,
  onDelete,
}: {
  projectId: string;
  project: Project | undefined;
  resource: ResourceDetail;
  meta: ResourceMeta;
  fields: ResourceField[];
  showErrors: boolean;
  onChange: (patch: Partial<ResourceMeta>) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [emptying, setEmptying] = useState(false);
  const replace = useReplaceRecords(projectId, resource.id);
  const problems = metaProblems(meta, fields);
  const shown = (key: keyof typeof problems) => (showErrors || key !== "name") && problems[key];
  const candidates = idCandidates(fields);
  const idType = candidates.find((field) => field.name === meta.idField)?.type;
  const projectDelay = project?.settings.defaultDelayMs ?? 0;
  const IconOf = RESOURCE_ICONS[resourceIconKeyFor({ icon: meta.icon })];
  const pathChanged = meta.basePath !== resource.basePath;

  return (
    <div className="flex flex-col gap-8">
      <Section
        id="identity"
        icon={IconOf}
        title={t("resources.settings.identity")}
        description={t("resources.settings.identityDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row label={t("resources.settings.name")} htmlFor={`${id}-name`}>
            <Input
              id={`${id}-name`}
              value={meta.name}
              maxLength={100}
              onChange={(event) => onChange({ name: event.target.value })}
              aria-invalid={shown("name")}
            />
            {shown("name") && <Problem>{t("errors.required")}</Problem>}
          </Row>
          <Row label={t("resources.settings.icon")}>
            <IconPicker
              value={resourceIconKeyFor({ icon: meta.icon })}
              onChange={(icon) => onChange({ icon })}
              name={`${id}-icon`}
            />
          </Row>
          <Row
            label={t("resources.settings.basePath")}
            htmlFor={`${id}-path`}
            hint={
              <HelpHint label={t("resources.settings.basePath")}>
                {t("resources.settings.basePathHelp")}
              </HelpHint>
            }
          >
            <Input
              id={`${id}-path`}
              value={meta.basePath}
              spellCheck={false}
              autoComplete="off"
              maxLength={255}
              onChange={(event) => onChange({ basePath: event.target.value })}
              aria-invalid={shown("basePath")}
              className="font-mono"
            />
            {shown("basePath") ? (
              <Problem>{t("resources.create.invalidPath")}</Problem>
            ) : (
              pathChanged && (
                <p className="mt-1.5 flex items-start gap-1.5 text-xs text-warning">
                  <IconWarning className="mt-px size-3.5 shrink-0" aria-hidden />
                  {t("resources.settings.pathChanged", { path: resource.basePath })}
                </p>
              )
            )}
          </Row>
        </div>
      </Section>

      <Section
        id="ids"
        icon={IconKey}
        title={t("resources.settings.ids")}
        description={t("resources.settings.idsHelp")}
      >
        <div className="flex flex-col gap-5">
          <Row label={t("resources.settings.idField")} htmlFor={`${id}-id`}>
            <Select
              id={`${id}-id`}
              value={idType ? meta.idField : NO_ID}
              onValueChange={(idField) => {
                if (idField !== NO_ID) onChange({ idField });
              }}
              options={[
                ...(idType ? [] : [{ value: NO_ID, label: t("resources.settings.pickIdField") }]),
                ...candidates.map((field) => ({
                  value: field.name,
                  label: `${field.name}  ${t(`resources.types.${field.type}`)}`,
                })),
              ]}
            />
            {shown("idField") && <Problem>{t("resources.settings.idFieldMissing")}</Problem>}
          </Row>
          <Row label={t("resources.settings.onCreate")}>
            <p className="text-sm text-fg-muted">
              {idType === "INTEGER"
                ? t("resources.settings.strategies.increment")
                : t("resources.settings.strategies.uuid")}
            </p>
          </Row>
        </div>
      </Section>

      <Section
        id="lists"
        icon={TabBehavior}
        title={t("resources.settings.lists")}
        description={t("resources.settings.listsDescription")}
      >
        <div className="flex flex-col gap-5">
          <Row
            label={t("resources.settings.defaultPageSize")}
            htmlFor={`${id}-size`}
            hint={
              <HelpHint label={t("resources.settings.defaultPageSize")}>
                {t("resources.settings.defaultPageSizeHelp")}
              </HelpHint>
            }
          >
            <NumberInput
              id={`${id}-size`}
              value={meta.defaultPageSize}
              onChange={(defaultPageSize) => onChange({ defaultPageSize })}
              min={1}
              max={meta.maxPageSize}
              invalid={shown("defaultPageSize")}
            />
            {shown("defaultPageSize") && (
              <Problem>
                {t("resources.settings.defaultPageSizeRange", {
                  max: Number.isNaN(meta.maxPageSize) ? MAX_PAGE_SIZE : meta.maxPageSize,
                })}
              </Problem>
            )}
          </Row>
          <Row
            label={t("resources.settings.maxPageSize")}
            htmlFor={`${id}-max`}
            hint={
              <HelpHint label={t("resources.settings.maxPageSize")}>
                {t("resources.settings.maxPageSizeHelp")}
              </HelpHint>
            }
          >
            <NumberInput
              id={`${id}-max`}
              value={meta.maxPageSize}
              onChange={(maxPageSize) => onChange({ maxPageSize })}
              min={1}
              max={MAX_PAGE_SIZE}
              invalid={shown("maxPageSize")}
            />
            {shown("maxPageSize") && (
              <Problem>{t("resources.settings.maxPageSizeRange", { max: MAX_PAGE_SIZE })}</Problem>
            )}
          </Row>
          <Row label={t("resources.settings.delay")} htmlFor={`${id}-delay`}>
            <div className="flex flex-col gap-2.5">
              <label className="flex items-center justify-between gap-3 text-sm text-fg-muted">
                {t("resources.settings.projectDelay", { ms: projectDelay })}
                <Switch
                  checked={meta.delayMs === null}
                  onCheckedChange={(inherit) =>
                    onChange({ delayMs: inherit ? null : projectDelay })
                  }
                />
              </label>
              {meta.delayMs !== null && (
                <NumberInput
                  id={`${id}-delay`}
                  value={meta.delayMs}
                  onChange={(delayMs) => onChange({ delayMs })}
                  min={0}
                  max={MAX_DELAY_MS}
                  step={50}
                  unit="ms"
                  invalid={shown("delayMs")}
                />
              )}
              {shown("delayMs") && (
                <Problem>{t("settings.responses.delayRange", { max: MAX_DELAY_MS })}</Problem>
              )}
            </div>
          </Row>
          <Row
            label={t("resources.settings.format")}
            hint={
              <HelpHint label={t("resources.settings.format")}>
                {t("resources.settings.formatHelp")}
              </HelpHint>
            }
          >
            <div className="flex flex-col gap-1 text-sm">
              {project && (
                <span className="text-fg-muted">
                  {t(`settings.responses.paginations.${project.settings.paginationStyle}`)}
                  <br />
                  {t(`settings.responses.envelopes.${project.settings.responseEnvelope}`)}
                </span>
              )}
              <Link
                to={`/app/projects/${projectId}/settings#responses`}
                className="w-fit font-medium text-brand hover:underline"
              >
                {t("resources.settings.changeInProject")}
              </Link>
            </div>
          </Row>
        </div>
      </Section>

      <Section
        id="danger"
        icon={IconWarning}
        title={t("resources.settings.danger")}
        description={t("resources.settings.dangerDescription")}
        tone="danger"
      >
        <div className="flex flex-col divide-y divide-line">
          {[
            {
              key: "empty",
              title: t("resources.settings.empty"),
              description: t("resources.settings.emptyDescription", {
                count: resource.recordCount,
              }),
              disabled: resource.recordCount === 0,
              onClick: () => setEmptying(true),
            },
            {
              key: "delete",
              title: t("resources.detail.delete"),
              description: t("resources.detail.deleteDescription"),
              disabled: false,
              onClick: onDelete,
            },
          ].map((action) => (
            <div
              key={action.key}
              className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-col gap-0.5">
                <p className="text-sm font-medium">{action.title}</p>
                <p className="text-sm text-fg-muted">{action.description}</p>
              </div>
              <Button
                variant="secondary"
                disabled={action.disabled}
                onClick={action.onClick}
                className="shrink-0 gap-2 border-danger/40 text-danger hover:bg-danger/10"
              >
                <IconDelete className="size-4" aria-hidden />
                {action.title}
              </Button>
            </div>
          ))}
        </div>
      </Section>

      <Dialog open={emptying} onOpenChange={setEmptying}>
        <DialogContent
          title={t("resources.settings.emptyTitle")}
          description={t("resources.settings.emptyConfirm", { count: resource.recordCount })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                className="bg-danger text-white hover:bg-danger/90"
                disabled={replace.isPending}
                onClick={() =>
                  replace.mutate([], {
                    onSuccess: () => {
                      setEmptying(false);
                      toast.success(t("resources.settings.emptied"));
                    },
                  })
                }
              >
                {t("resources.settings.empty")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}
