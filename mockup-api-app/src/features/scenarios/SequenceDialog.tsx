import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";

import type { Scenario } from "./api";
import {
  MAX_STEP_SECONDS,
  MAX_STEPS,
  MIN_STEP_SECONDS,
  useSaveSequence,
  type Sequence,
  type SequenceRequest,
} from "./sequences-api";

const NONE = "__none";
type Unit = "s" | "min";
const UNITS: readonly Unit[] = ["s", "min"];

interface DraftStep {
  key: number;
  scenarioId: string | null;
  amount: number;
  unit: Unit;
}

const toDraft = (seconds: number, scenarioId: string | null, key: number): DraftStep =>
  seconds % 60 === 0
    ? { key, scenarioId, amount: seconds / 60, unit: "min" }
    : { key, scenarioId, amount: seconds, unit: "s" };

const secondsOf = (step: DraftStep) =>
  Math.round(step.unit === "min" ? step.amount * 60 : step.amount);

/** Names a sequence and lays out its steps: which scenario, for how long, and whether it repeats. */
export function SequenceDialog({
  projectId,
  scenarios,
  sequence,
  onDone,
}: {
  projectId: string;
  scenarios: Scenario[];
  sequence?: Sequence;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const save = useSaveSequence(projectId);
  const [name, setName] = useState(sequence?.name ?? "");
  const [loop, setLoop] = useState(sequence?.loop ?? true);
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    sequence
      ? sequence.steps.map((step, index) => toDraft(step.seconds, step.scenarioId, index))
      : [toDraft(120, null, 0), toDraft(60, scenarios[0]?.id ?? null, 1)],
  );
  const [nextKey, setNextKey] = useState(steps.length);
  const [showErrors, setShowErrors] = useState(false);

  const badStep = (step: DraftStep) => {
    const seconds = secondsOf(step);
    return !Number.isFinite(seconds) || seconds < MIN_STEP_SECONDS || seconds > MAX_STEP_SECONDS;
  };
  const nameMissing = !name.trim();
  const invalid = nameMissing || steps.length === 0 || steps.some(badStep);

  const update = (key: number, patch: Partial<DraftStep>) =>
    setSteps((current) => current.map((step) => (step.key === key ? { ...step, ...patch } : step)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setShowErrors(true);
    if (invalid) return;
    const body: SequenceRequest = {
      name: name.trim(),
      loop,
      steps: steps.map((step) => ({ scenarioId: step.scenarioId, seconds: secondsOf(step) })),
    };
    save.mutate(
      { id: sequence?.id, body },
      {
        onSuccess: (saved) => {
          toast.success(
            t(sequence ? "scenarios.sequences.toasts.saved" : "scenarios.sequences.toasts.created"),
            saved.name,
          );
          onDone();
        },
        onError: () => toast.error(t("scenarios.sequences.toasts.saveFailed")),
      },
    );
  };

  const options = [
    { value: NONE, label: t("scenarios.sequences.noScenario") },
    ...scenarios.map((scenario) => ({ value: scenario.id, label: scenario.name })),
  ];

  return (
    <DialogContent
      title={t(sequence ? "scenarios.sequences.editTitle" : "scenarios.sequences.newTitle")}
      description={t("scenarios.sequences.dialogDescription")}
      className="max-w-xl"
      footer={
        <>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="sequence-form" disabled={save.isPending}>
            {sequence ? t("editor.save") : t("scenarios.sequences.create")}
          </Button>
        </>
      }
    >
      <form id="sequence-form" onSubmit={submit} noValidate className="flex flex-col gap-5">
        <Field
          label={t("scenarios.sequences.name")}
          error={showErrors && nameMissing ? t("scenarios.sequences.nameRequired") : undefined}
        >
          {(control) => (
            <Input
              {...control}
              value={name}
              maxLength={80}
              placeholder={t("scenarios.sequences.namePlaceholder")}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t("scenarios.sequences.steps")}</legend>
          <ol className="flex flex-col gap-2">
            {steps.map((step, index) => (
              <li key={step.key} className="flex flex-wrap items-center gap-2">
                <span className="w-5 text-center text-sm text-fg-subtle tabular-nums">
                  {index + 1}
                </span>
                <div className="min-w-44 flex-1">
                  <Select
                    value={step.scenarioId ?? NONE}
                    onValueChange={(value) =>
                      update(step.key, { scenarioId: value === NONE ? null : value })
                    }
                    aria-label={t("scenarios.sequences.stepScenario", { index: index + 1 })}
                    options={options}
                  />
                </div>
                <div className="w-24">
                  <label htmlFor={`${id}-${step.key}`} className="sr-only">
                    {t("scenarios.sequences.stepLength", { index: index + 1 })}
                  </label>
                  <NumberInput
                    id={`${id}-${step.key}`}
                    value={step.amount}
                    min={1}
                    max={step.unit === "min" ? MAX_STEP_SECONDS / 60 : MAX_STEP_SECONDS}
                    invalid={showErrors && badStep(step)}
                    onChange={(amount) => update(step.key, { amount })}
                  />
                </div>
                <div className="w-24">
                  <Select
                    value={step.unit}
                    onValueChange={(unit) => update(step.key, { unit })}
                    aria-label={t("scenarios.sequences.unit")}
                    options={UNITS.map((unit) => ({
                      value: unit,
                      label: t(`scenarios.sequences.units.${unit}`),
                    }))}
                  />
                </div>
                <button
                  type="button"
                  disabled={steps.length === 1}
                  onClick={() =>
                    setSteps((current) => current.filter((other) => other.key !== step.key))
                  }
                  aria-label={t("scenarios.sequences.removeStep", { index: index + 1 })}
                  className="grid size-9 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg disabled:opacity-40"
                >
                  <IconClose className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
          {showErrors && steps.some(badStep) && (
            <p className="text-xs text-danger">
              {t("scenarios.sequences.stepError", { min: MIN_STEP_SECONDS })}
            </p>
          )}
          <button
            type="button"
            disabled={steps.length >= MAX_STEPS}
            onClick={() => {
              setSteps((current) => [...current, toDraft(60, null, nextKey)]);
              setNextKey((key) => key + 1);
            }}
            className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-50"
          >
            <IconPlus className="size-4" aria-hidden />
            {t("scenarios.sequences.addStep")}
          </button>
        </fieldset>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="sequence-loop" className="text-sm font-medium">
            {t("scenarios.sequences.loop")}
          </label>
          <Switch id="sequence-loop" checked={loop} onCheckedChange={setLoop} />
        </div>
      </form>
    </DialogContent>
  );
}
