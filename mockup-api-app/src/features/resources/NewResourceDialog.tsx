import { Dialog as DialogPrimitive } from "radix-ui";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { IconClose, IconCode, IconPlus, IconStartBlank } from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { Switch } from "@/components/ui/Switch";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { METHOD_SOFT } from "@/features/endpoints/endpoint-styles";
import { ApiError, NETWORK_ERROR } from "@/lib/api/api-error";
import { IconChoice } from "@/features/projects/AppearancePickers";
import { cn } from "@/lib/cn";

import { useCreateResource } from "./api";
import {
  ALL_OPERATIONS,
  BASE_PATH,
  BLANK_FIELDS,
  inferFromJson,
  OPERATIONS,
  suggestPath,
  type ResourceOperation,
} from "./resource-fields";
import { METHOD_OF, ROUTE_GROUPS } from "./resource-routes";
import { COMMON_RESOURCE_ICONS, type ResourceIconKey } from "./resource-visuals";

const STARTS = ["blank", "json"] as const;
type Start = (typeof STARTS)[number];

const START_ICON = { blank: IconStartBlank, json: IconCode } as const;

const EXAMPLE = `[
  { "id": 1, "name": "Ash", "badges": 8 },
  { "id": 2, "name": "Misty", "badges": 2 }
]`;

/**
 * "New resource": its name, the base path (suggested from the name until edited) and how it
 * starts, blank or from a pasted JSON example; on the right, which of its routes are on.
 * Creating it opens its fields.
 */
export function NewResourceDialog({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateResource(projectId);
  const [name, setName] = useState("");
  const [path, setPath] = useState("");
  const [pathEdited, setPathEdited] = useState(false);
  const [start, setStart] = useState<Start>("blank");
  const [json, setJson] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pathTaken, setPathTaken] = useState(false);
  const [icon, setIcon] = useState<ResourceIconKey>("database");
  const [operations, setOperations] = useState<ResourceOperation[]>(ALL_OPERATIONS);
  const toggle = (operation: ResourceOperation) =>
    setOperations((current) =>
      current.includes(operation)
        ? current.filter((value) => value !== operation)
        : ALL_OPERATIONS.filter((value) => value === operation || current.includes(value)),
    );

  const basePath = pathEdited ? path : name.trim() ? suggestPath(name) : "";
  const inference = start === "json" && json.trim() ? inferFromJson(json) : null;

  const nameError = submitted && !name.trim() ? t("errors.required") : undefined;
  const pathError = pathTaken
    ? t("resources.create.pathTaken")
    : !submitted
      ? undefined
      : !basePath
        ? t("errors.required")
        : !BASE_PATH.test(basePath)
          ? t("resources.create.invalidPath")
          : undefined;
  const jsonError =
    start !== "json"
      ? undefined
      : inference && !inference.ok
        ? t(`resources.create.json.${inference.error}`)
        : submitted && !inference
          ? t("errors.required")
          : undefined;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || !BASE_PATH.test(basePath)) return;
    if (start === "json" && !inference?.ok) return;
    if (operations.length === 0) return;
    create.mutate(
      {
        name: name.trim(),
        icon,
        basePath,
        operations,
        fields: inference?.ok ? inference.fields : BLANK_FIELDS,
        ...(inference?.ok && { records: inference.records }),
      },
      {
        onSuccess: (resource) => {
          toast.success(t("resources.create.created"), resource.basePath);
          void navigate(`/app/projects/${projectId}/resources/${resource.id}`);
        },
        onError: (error) => {
          if (error instanceof ApiError && error.status === 409) setPathTaken(true);
        },
      },
    );
  };

  const error = create.error;
  const generalError =
    error instanceof ApiError && error.status !== 409
      ? error.is(NETWORK_ERROR)
        ? t("errors.network")
        : (error.detail ?? t("errors.unexpected"))
      : undefined;

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
      <DialogPrimitive.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-4xl -translate-1/2 flex-col overflow-hidden rounded-2xl bg-surface shadow-overlay data-[state=open]:animate-pop-in">
        <form
          id="new-resource"
          noValidate
          onSubmit={onSubmit}
          className="flex flex-col gap-5 overflow-y-auto p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <span className="inline-flex items-center gap-2.5 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
                <span aria-hidden className="inline-flex gap-[3px]">
                  <span className="size-1 rounded-full bg-brand" />
                  <span className="size-1 rounded-full bg-brand/70" />
                  <span className="size-1 rounded-full bg-brand/40" />
                </span>
                {t("nav.resources")}
              </span>
              <DialogPrimitive.Title className="text-2xl font-bold tracking-[-0.03em]">
                {t("resources.create.title")}
              </DialogPrimitive.Title>
              <DialogPrimitive.Description className="sr-only">
                {t("resources.create.title")}
              </DialogPrimitive.Description>
            </div>
            <DialogPrimitive.Close
              className="-mt-1 -mr-2 rounded-lg p-1.5 text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
              aria-label={t("common.close")}
            >
              <IconClose className="size-4" />
            </DialogPrimitive.Close>
          </div>

          {generalError && <Alert tone="danger">{generalError}</Alert>}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="flex flex-col gap-5">
              <Field label={t("resources.create.name")} error={nameError}>
                {(control) => (
                  <Input
                    {...control}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={t("resources.create.namePlaceholder")}
                    autoComplete="off"
                    maxLength={100}
                    className="h-11 rounded-xl"
                  />
                )}
              </Field>

              <Field label={t("resources.create.path")} error={pathError}>
                {(control) => (
                  <div className="flex h-11 items-center overflow-hidden rounded-xl border border-line bg-surface font-mono text-sm transition-colors focus-within:border-brand has-aria-invalid:border-danger">
                    <input
                      {...control}
                      value={basePath}
                      onChange={(event) => {
                        setPathEdited(true);
                        setPathTaken(false);
                        setPath(event.target.value);
                      }}
                      spellCheck={false}
                      autoComplete="off"
                      placeholder="/trainers"
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-fg outline-none placeholder:text-fg-subtle"
                    />
                  </div>
                )}
              </Field>

              <IconChoice
                value={icon}
                common={COMMON_RESOURCE_ICONS}
                onChange={setIcon}
                name="resource-icon"
              />

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">{t("resources.create.start")}</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {STARTS.map((option) => {
                    const Icon = START_ICON[option];
                    const selected = option === start;
                    return (
                      <label
                        key={option}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors",
                          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
                          selected
                            ? "border-brand bg-brand-soft/40"
                            : "border-line hover:border-line-strong",
                        )}
                      >
                        <input
                          type="radio"
                          name="resource-start"
                          value={option}
                          checked={selected}
                          onChange={() => setStart(option)}
                          className="sr-only"
                        />
                        <Icon
                          className={cn(
                            "mt-0.5 size-[18px] shrink-0",
                            selected ? "text-brand-text" : "text-fg-subtle",
                          )}
                          aria-hidden
                        />
                        <span className="flex flex-col gap-0.5">
                          <span className="text-sm font-medium text-fg">
                            {t(`resources.create.starts.${option}.label`)}
                          </span>
                          <span className="text-xs text-fg-muted">
                            {t(`resources.create.starts.${option}.description`)}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {start === "json" && (
                <Field
                  label={t("resources.create.json.label")}
                  error={jsonError}
                  hint={
                    inference?.ok
                      ? t("resources.create.json.detected", {
                          fields: inference.fields.length,
                          count: inference.records.length,
                        })
                      : undefined
                  }
                >
                  {(control) => (
                    <Textarea
                      {...control}
                      value={json}
                      onChange={(event) => setJson(event.target.value)}
                      rows={7}
                      spellCheck={false}
                      placeholder={EXAMPLE}
                      className="min-h-0 resize-y rounded-xl font-mono text-xs"
                    />
                  )}
                </Field>
              )}
            </div>

            {/* The routes it answers, each one on or off. */}
            <fieldset className="flex flex-col gap-3 md:border-l md:border-line md:pl-6">
              <legend className="mb-3 flex w-full items-center justify-between gap-3">
                <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-fg-subtle uppercase">
                  {t("resources.create.endpoints")}
                </span>
                <span className="text-xs text-fg-subtle tabular-nums">
                  {operations.length}/{OPERATIONS.length}
                </span>
              </legend>
              <div className="flex flex-col gap-5">
                {ROUTE_GROUPS.map((group) => {
                  const title = t(`resources.crud.groups.${group.key}`);
                  return (
                    <section key={group.key} className="flex flex-col gap-1">
                      <div className="flex items-center gap-3 border-b border-line pb-2">
                        <span className="flex min-w-0 flex-1 items-baseline gap-2 text-sm">
                          <span className="font-medium text-fg">{title}</span>
                          <span className="truncate font-mono text-xs text-fg-subtle">
                            {basePath || "/…"}
                            {group.key === "record" && "/{id}"}
                          </span>
                        </span>
                      </div>
                      <ul className="flex flex-col">
                        {group.operations.map((operation) => {
                          const on = operations.includes(operation);
                          const method = METHOD_OF[operation];
                          return (
                            <li key={operation}>
                              <label className="flex cursor-pointer items-center gap-3 py-2 pl-1">
                                <span
                                  className={cn(
                                    "w-14 shrink-0 rounded-md py-0.5 text-center font-mono text-[10px] font-semibold transition-opacity",
                                    METHOD_SOFT[method],
                                    !on && "opacity-40",
                                  )}
                                >
                                  {method}
                                </span>
                                <span
                                  className={cn(
                                    "min-w-0 flex-1 text-sm",
                                    on ? "text-fg" : "text-fg-subtle",
                                  )}
                                >
                                  {t(`resources.operations.${operation}`)}
                                </span>
                                <Switch
                                  checked={on}
                                  onCheckedChange={() => toggle(operation)}
                                  aria-label={t(`resources.operations.${operation}`)}
                                />
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  );
                })}
              </div>
              {submitted && operations.length === 0 && (
                <p className="text-xs text-danger">{t("resources.create.noOperations")}</p>
              )}
            </fieldset>
          </div>
        </form>

        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <DialogPrimitive.Close className="h-10 rounded-xl border border-line px-4 text-sm font-medium whitespace-nowrap text-fg transition-colors hover:bg-subtle">
            {t("common.cancel")}
          </DialogPrimitive.Close>
          <button
            type="submit"
            form="new-resource"
            disabled={create.isPending}
            className="group inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-semibold whitespace-nowrap text-brand-fg transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            <IconPlus
              className="size-4 transition-transform duration-300 group-hover:rotate-90"
              aria-hidden
            />
            {create.isPending ? t("resources.create.saving") : t("resources.create.submit")}
          </button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
