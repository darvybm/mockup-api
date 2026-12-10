import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/Button";
import { DialogClose, DialogContent } from "@/components/ui/Dialog";
import { cn } from "@/lib/cn";

import { PRESET_GROUPS, SCENARIO_HEADER, slugify, type ScenarioPreset } from "./api";
import { GROUP_TINTS, PRESET_ICONS } from "./preset-icons";
import { useIdentity } from "./use-identity";

interface NewProps {
  /** A ready-made scenario already picked, as the overview's shortcuts open it. */
  initialPreset?: ScenarioPreset | null;
  pending: boolean;
  onSubmit: (
    body: { name: string; slug: string; preset: ScenarioPreset | null },
    onError: (error: unknown) => boolean,
  ) => void;
}

/** Picks what a scenario starts from, a ready-made one or nothing, and names it. */
export function NewScenarioDialog({ initialPreset = null, pending, onSubmit }: NewProps) {
  const { t } = useTranslation();
  const suggestedName = initialPreset ? t(`scenarios.presets.${initialPreset}.name`) : "";
  const identity = useIdentity({ name: suggestedName, slug: slugify(suggestedName) }, true);
  const [preset, setPreset] = useState<ScenarioPreset | null>(initialPreset);

  const choose = (next: ScenarioPreset | null) => {
    setPreset(next);
    identity.suggest(next ? t(`scenarios.presets.${next}.name`) : "");
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (identity.valid()) {
      onSubmit({ name: identity.name, slug: identity.slug, preset }, identity.onError);
    }
  };

  const tile = (
    value: ScenarioPreset | null,
    tint: keyof typeof GROUP_TINTS,
    title: string,
    description: string,
  ) => {
    const selected = value === preset;
    const Icon = PRESET_ICONS[value ?? "blank"];
    return (
      <label
        key={value ?? "blank"}
        className={cn(
          "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
          "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
          selected ? "border-brand bg-brand/6" : "border-line hover:border-line-strong",
        )}
      >
        <input
          type="radio"
          name="scenario-preset"
          checked={selected}
          onChange={() => choose(value)}
          className="sr-only"
        />
        <span
          aria-hidden
          className={cn("grid size-9 shrink-0 place-items-center rounded-lg", GROUP_TINTS[tint])}
        >
          <Icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-medium text-fg">{title}</span>
          <span className="text-xs text-fg-muted">{description}</span>
        </span>
      </label>
    );
  };

  return (
    <DialogContent
      title={t("scenarios.create.title")}
      className="max-w-2xl"
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="new-scenario" disabled={pending}>
            {t("scenarios.create.submit")}
          </Button>
        </>
      }
    >
      <form id="new-scenario" onSubmit={submit} noValidate className="flex flex-col gap-6">
        {identity.fields}
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 text-sm font-medium text-fg">
            {t("scenarios.create.startFrom")}
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {tile(
              null,
              "blank",
              t("scenarios.create.blank"),
              t("scenarios.create.blankDescription"),
            )}
          </div>
          {PRESET_GROUPS.map((group) => (
            <div key={group.key} className="flex flex-col gap-2">
              <p className="text-xs font-medium text-fg-subtle">
                {t(`scenarios.presetGroups.${group.key}`)}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {group.presets.map((option) =>
                  tile(
                    option,
                    group.key,
                    t(`scenarios.presets.${option}.name`),
                    t(`scenarios.presets.${option}.description`),
                  ),
                )}
              </div>
            </div>
          ))}
        </fieldset>
      </form>
    </DialogContent>
  );
}

interface RenameProps {
  initial: { name: string; slug: string };
  pending: boolean;
  onSubmit: (values: { name: string; slug: string }, onError: (error: unknown) => boolean) => void;
}

/** Changes a scenario's name and header value. */
export function RenameScenarioDialog({ initial, pending, onSubmit }: RenameProps) {
  const { t } = useTranslation();
  const identity = useIdentity(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (identity.valid()) onSubmit({ name: identity.name, slug: identity.slug }, identity.onError);
  };
  return (
    <DialogContent
      title={t("scenarios.renameTitle")}
      description={t("scenarios.renameDescription", { header: SCENARIO_HEADER })}
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="rename-scenario" disabled={pending}>
            {t("common.save")}
          </Button>
        </>
      }
    >
      <form id="rename-scenario" onSubmit={submit} noValidate>
        {identity.fields}
      </form>
    </DialogContent>
  );
}
