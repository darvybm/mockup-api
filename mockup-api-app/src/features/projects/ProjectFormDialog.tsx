import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog as DialogPrimitive, Popover } from "radix-ui";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import {
  IconChevronDown,
  IconClose,
  IconInfo,
  IconPlus,
  IconStartBlank,
  IconStartImport,
  IconStartTemplate,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { InDevelopment } from "@/features/landing/InDevelopment";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";

import { useCreateProject, useUpdateProject, type ProjectSummary } from "./api";
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  projectSchema,
  type ProjectValues,
} from "./project-schema";
import {
  colorFromName,
  iconKeyFor,
  isProjectColor,
  PROJECT_COLORS,
  PROJECT_ICON_KEYS,
  PROJECT_ICONS,
  tintFor,
  type ProjectColor,
  type ProjectIconKey,
} from "./project-visuals";

const MAX_LENGTHS: Record<keyof ProjectValues, number> = {
  name: PROJECT_NAME_MAX_LENGTH,
  description: PROJECT_DESCRIPTION_MAX_LENGTH,
};

const STARTS = [
  { key: "blank", icon: IconStartBlank, available: true },
  { key: "template", icon: IconStartTemplate, available: false },
  { key: "import", icon: IconStartImport, available: false },
] as const;

/** Characters used against the limit, shown next to a label. */
function Counter({ value, max }: { value: string; max: number }) {
  return (
    <span
      className={cn(
        "font-mono text-[11px] tabular-nums",
        value.length > max ? "text-danger" : "text-fg-subtle",
      )}
    >
      {value.length}/{max}
    </span>
  );
}

/** The folder the project will get in the list, updated as the user types. */
function FolderPreview({
  name,
  description,
  color,
  icon,
  publicId,
}: {
  name: string;
  description: string;
  color: ProjectColor;
  icon: ProjectIconKey;
  /** The real mock id when editing; hidden while creating (it is assigned on create). */
  publicId?: string | undefined;
}) {
  const { t } = useTranslation();
  const shownName = name.trim() || t("projects.create.previewName");
  const tint = tintFor({ name: shownName, color });
  const ProjectIcon = PROJECT_ICONS[icon];

  return (
    <div aria-hidden className="w-full max-w-[280px]">
      <div className="relative h-[120px]">
        <span
          className={cn(
            "absolute top-0 left-0 flex h-7 w-28 items-center rounded-t-[14px] px-3.5 font-mono text-xs font-semibold transition-colors duration-300",
            tint.folder,
            tint.text,
          )}
        >
          <ProjectIcon className="size-4" />
        </span>
        <span
          className={cn(
            "absolute inset-x-0 top-7 bottom-0 rounded-tr-2xl transition-colors duration-300",
            tint.folder,
          )}
        />
        <span className="absolute inset-x-6 top-9 h-20 rotate-[-2deg] rounded-lg bg-surface/60" />
        <span className="absolute inset-x-4 top-11 flex h-20 flex-col gap-1.5 rounded-lg bg-surface px-3.5 py-3 font-mono text-[11px] shadow-[0_2px_8px_rgb(0_0_0/0.06)]">
          <span className="text-fg-subtle">{t("projects.noEndpoints")}</span>
          <span className="h-1.5 w-3/4 rounded-full bg-subtle" />
          <span className="h-1.5 w-1/2 rounded-full bg-subtle" />
        </span>
      </div>
      <div className="relative -mt-5 flex flex-col gap-2.5 rounded-2xl bg-surface p-4 shadow-card">
        <div className="flex flex-col">
          <span className={cn("truncate font-semibold", !name.trim() && "text-fg-subtle")}>
            {shownName}
          </span>
          {!publicId && (
            <span className="text-[11px] text-fg-subtle">
              {t("projects.create.previewJustNow")}
            </span>
          )}
        </div>
        <p
          className={cn(
            "line-clamp-2 min-h-8 text-xs leading-4",
            description.trim() ? "text-fg-muted" : "text-fg-subtle italic",
          )}
        >
          {description.trim() || t("projects.noDescription")}
        </p>
        <div className="flex items-center justify-between border-t border-line pt-2.5 font-mono text-[11px]">
          <span className="text-fg-muted">
            /m/
            <span className={cn("text-brand-text", !publicId && "tracking-widest")}>
              {publicId ?? "••••••••"}
            </span>
          </span>
          <span className="font-sans text-fg-subtle">{t("projects.endpoints", { count: 0 })}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * The project icon: a button with the current one that opens a small grid of icons. (A full
 * catalog with search will live here later.)
 */
function IconPicker({
  value,
  color,
  onChange,
}: {
  value: ProjectIconKey;
  color: ProjectColor;
  onChange: (icon: ProjectIconKey) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const tint = tintFor({ name: "", color });
  const Current = PROJECT_ICONS[value];

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={t("projects.create.pickIcon")}
        className="flex h-9 items-center gap-2 rounded-lg border border-line pr-2 pl-1 text-sm text-fg-muted transition-colors hover:border-line-strong data-[state=open]:border-brand"
      >
        <span className={cn("grid size-7 place-items-center rounded-md", tint.folder, tint.text)}>
          <Current className="size-4" aria-hidden />
        </span>
        <IconChevronDown className="size-4" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={6}
          className="z-50 rounded-xl border border-line bg-surface p-2 shadow-overlay data-[state=open]:animate-pop-in"
        >
          <fieldset className="grid grid-cols-8 gap-1">
            <legend className="sr-only">{t("projects.create.icon")}</legend>
            {PROJECT_ICON_KEYS.map((option) => {
              const Icon = PROJECT_ICONS[option];
              const selected = option === value;
              return (
                <label
                  key={option}
                  title={t(`projects.icons.${option}`)}
                  className={cn(
                    "grid size-9 place-items-center rounded-lg transition-colors",
                    "has-focus-visible:outline-2 has-focus-visible:outline-brand",
                    selected
                      ? cn(tint.folder, tint.text)
                      : "text-fg-muted hover:bg-subtle hover:text-fg",
                  )}
                >
                  <input
                    type="radio"
                    name="project-icon"
                    value={option}
                    checked={selected}
                    onChange={() => {
                      onChange(option);
                      setOpen(false);
                    }}
                    className="sr-only"
                  />
                  <Icon className="size-5" aria-hidden />
                  <span className="sr-only">{t(`projects.icons.${option}`)}</span>
                </label>
              );
            })}
          </fieldset>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * Content of the project dialog, to create a project or edit one: name, description, color and
 * icon beside a live preview of its folder. Creating also asks how to start (blank for now) and
 * opens the project; the advanced settings live in its Configuration page.
 */
export function ProjectFormDialog({
  project,
  onDone,
}: {
  /** The project to edit; without it the dialog creates one. */
  project?: ProjectSummary;
  /** Called after saving an edit, so the caller can close the dialog. */
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateProject();
  const update = useUpdateProject(project?.id ?? "");
  const mutation = project ? update : create;
  const copy = project ? "edit" : "create";
  const form = useForm<ProjectValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: project?.name ?? "", description: project?.description ?? "" },
  });
  const [name, description] = useWatch({
    control: form.control,
    name: ["name", "description"],
  });

  // Until the user picks one, the color follows the name, as the list would show it.
  const [pickedColor, setPickedColor] = useState<ProjectColor | null>(
    isProjectColor(project?.color) ? project.color : null,
  );
  const color = pickedColor ?? colorFromName(name.trim() || t("projects.create.previewName"));
  const [icon, setIcon] = useState<ProjectIconKey>(project ? iconKeyFor(project) : "folder");

  const onSubmit = form.handleSubmit((values) => {
    mutation.mutate(
      {
        name: values.name,
        color,
        icon,
        ...(values.description && { description: values.description }),
      },
      {
        onSuccess: (saved) => {
          if (project) {
            toast.success(t("projects.edit.saved"), saved.name);
            onDone?.();
          } else {
            toast.success(t("projects.create.created"), saved.name);
            void navigate(`/app/projects/${saved.id}`);
          }
        },
        onError: (error) => {
          if (!(error instanceof ApiError)) {
            return;
          }
          // A name already in use, or field errors from the server, land next to their input.
          if (error.status === 409) {
            form.setError("name", { type: "server", message: t("projects.create.nameTaken") });
          }
          for (const { field, message } of error.fieldErrors) {
            if (field === "name" || field === "description") {
              form.setError(field, { type: "server", message });
            }
          }
        },
      },
    );
  });

  const fieldError = (field: keyof ProjectValues) => {
    const message = form.formState.errors[field]?.message;
    if (!message) {
      return undefined;
    }
    return message === "errors.required" || message === "errors.maxLength"
      ? t(message, { max: MAX_LENGTHS[field] })
      : message;
  };

  // Errors that belong to no field (network, server) show above the form.
  const error = mutation.error;
  const generalError =
    error instanceof ApiError && error.status !== 409 && error.fieldErrors.length === 0
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : t("errors.unexpected")
      : undefined;

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-3xl -translate-1/2 flex-col overflow-hidden rounded-2xl bg-surface shadow-overlay data-[state=open]:animate-pop-in">
        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_300px]">
          <form
            id="project-form"
            noValidate
            onSubmit={(event) => void onSubmit(event)}
            className="flex flex-col gap-4 p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
                  <span aria-hidden className="inline-flex gap-[3px]">
                    <span className="size-1 rounded-full bg-brand" />
                    <span className="size-1 rounded-full bg-brand/70" />
                    <span className="size-1 rounded-full bg-brand/40" />
                  </span>
                  {t(`projects.${copy}.label`)}
                </span>
                <DialogPrimitive.Title className="text-2xl font-bold tracking-[-0.03em]">
                  {t(`projects.${copy}.title`)}
                </DialogPrimitive.Title>
                <DialogPrimitive.Description className="text-sm text-fg-muted">
                  {t(`projects.${copy}.description`)}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close
                className="-mt-1 -mr-2 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg md:hidden"
                aria-label={t("common.close")}
              >
                <IconClose className="size-4" />
              </DialogPrimitive.Close>
            </div>

            {generalError && <Alert tone="danger">{generalError}</Alert>}

            {!project && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">{t("projects.create.start")}</legend>
                <div className="flex flex-wrap gap-2">
                  {STARTS.map((start) => {
                    const Icon = start.icon;
                    return (
                      <label
                        key={start.key}
                        className={cn(
                          "flex h-10 items-center gap-2 rounded-xl border px-3 text-sm transition-colors",
                          start.available
                            ? "border-brand bg-brand-soft/40 font-medium text-fg has-focus-visible:outline-2 has-focus-visible:outline-brand"
                            : "cursor-not-allowed border-line text-fg-subtle",
                        )}
                      >
                        <input
                          type="radio"
                          name="project-start"
                          value={start.key}
                          defaultChecked={start.available}
                          disabled={!start.available}
                          className="sr-only"
                        />
                        <Icon
                          className={cn(
                            "size-[18px]",
                            start.available ? "text-brand" : "opacity-70",
                          )}
                          aria-hidden
                        />
                        {t(`projects.create.starts.${start.key}`)}
                        {!start.available && <InDevelopment />}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <Field
              label={t("projects.create.name")}
              labelAside={<Counter value={name} max={PROJECT_NAME_MAX_LENGTH} />}
              error={fieldError("name")}
            >
              {(control) => (
                <Input
                  {...control}
                  {...form.register("name")}
                  placeholder={t("projects.create.namePlaceholder")}
                  autoComplete="off"
                  className="h-11 rounded-xl"
                />
              )}
            </Field>
            <Field
              label={t("projects.create.descriptionLabel")}
              labelAside={
                <span className="flex items-center gap-2">
                  <span className="text-xs text-fg-subtle">{t("projects.create.optional")}</span>
                  <Counter value={description} max={PROJECT_DESCRIPTION_MAX_LENGTH} />
                </span>
              }
              error={fieldError("description")}
            >
              {(control) => (
                <Textarea
                  {...control}
                  {...form.register("description")}
                  rows={2}
                  placeholder={t("projects.create.descriptionPlaceholder")}
                  className="rounded-xl"
                />
              )}
            </Field>
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">{t("projects.create.color")}</legend>
                <div className="grid grid-cols-6 gap-2">
                  {PROJECT_COLORS.map((option) => {
                    const selected = option === color;
                    return (
                      <label
                        key={option}
                        title={t(`projects.colors.${option}`)}
                        className={cn(
                          "h-8 rounded-lg transition-transform duration-200 hover:-translate-y-0.5",
                          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                          selected && "ring-2 ring-fg ring-offset-2 ring-offset-surface",
                          tintFor({ name: "", color: option }).folder,
                        )}
                      >
                        <input
                          type="radio"
                          name="project-color"
                          value={option}
                          checked={selected}
                          onChange={() => setPickedColor(option)}
                          className="sr-only"
                        />
                        <span className="sr-only">{t(`projects.colors.${option}`)}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="flex flex-col gap-2">
                <span className="mb-2 text-sm font-medium">{t("projects.create.icon")}</span>
                <IconPicker value={icon} color={color} onChange={setIcon} />
              </div>
            </div>
          </form>

          {/* Live preview of the folder, on the dot grid of the landing. */}
          <div className="relative hidden flex-col items-center justify-center gap-4 border-l border-line bg-canvas p-6 md:flex">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--color-dot-strong)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_center,#000_30%,transparent_80%)] bg-size-[16px_16px]"
            />
            <DialogPrimitive.Close
              className="absolute top-4 right-4 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              aria-label={t("common.close")}
            >
              <IconClose className="size-4" />
            </DialogPrimitive.Close>
            <div className="relative flex w-full flex-col items-center gap-4">
              <FolderPreview
                name={name}
                description={description}
                color={color}
                icon={icon}
                publicId={project?.publicId}
              />
              <span className="font-mono text-[11px] text-fg-subtle">
                {t("projects.create.previewCaption")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-xs text-fg-subtle">
            <IconInfo className="size-4 shrink-0" aria-hidden />
            {t("projects.create.settingsHint")}
          </span>
          <div className="flex shrink-0 justify-end gap-2">
            <DialogPrimitive.Close className="h-10 rounded-xl border border-line px-4 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:bg-subtle">
              {t("common.cancel")}
            </DialogPrimitive.Close>
            <button
              type="submit"
              form="project-form"
              disabled={mutation.isPending}
              className="group inline-flex h-10 items-center gap-2 rounded-xl bg-brand pr-2 pl-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {!project && (
                <IconPlus
                  className="size-4 transition-transform duration-300 group-hover:rotate-90"
                  aria-hidden
                />
              )}
              {mutation.isPending ? t(`projects.${copy}.saving`) : t(`projects.${copy}.submit`)}
              <span className="rounded-md bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                Enter
              </span>
            </button>
          </div>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
