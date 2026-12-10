import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { HelpHint } from "@/components/ui/HelpHint";
import { NumberInput } from "@/components/ui/NumberInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { useSnapshots } from "@/features/snapshots/api";
import { useSnapshotTitle } from "@/features/snapshots/snapshot-title";

import {
  CALM_NETWORK,
  SCENARIO_TEMPLATES,
  type Scenario,
  type ScenarioAuth,
  type ScenarioNetwork,
  type ScenarioUpdate,
} from "./api";
import { PART_ICONS } from "./part-icons";
import type { PartKey } from "./scenario-parts";

export const ADD_BUTTON =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:border-line-strong hover:bg-subtle data-[state=open]:bg-subtle disabled:opacity-60";
const REMOVE_BUTTON =
  "inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sm text-fg-muted transition-colors hover:bg-subtle hover:text-fg";

interface SectionProps {
  part: PartKey;
  /** Whether the scenario changes this part. */
  on: boolean;
  /** Shown at the right while the part is off: usually a button that switches it on. */
  action: ReactNode;
  /** Switches the part off, for parts that are a single setting. */
  onRemove?: () => void;
  children?: ReactNode;
}

/**
 * One part of a scenario. Off, it is a single line that says nothing changes and offers to
 * change it; on, it shows its settings.
 */
export function Section({ part, on, action, onRemove, children }: SectionProps) {
  const { t } = useTranslation();
  const Icon = PART_ICONS[part];
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="rounded-2xl bg-surface shadow-card">
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-subtle text-fg-subtle">
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1.5">
            <h2 id={titleId} className="text-[15px] font-semibold text-fg">
              {t(`scenarios.sections.${part}.title`)}
            </h2>
            <HelpHint label={t("scenarios.sections.helpLabel")}>
              {t(`scenarios.sections.${part}.help`)}
            </HelpHint>
          </span>
          <span className="text-sm text-fg-muted">{t(`scenarios.sections.${part}.subtitle`)}</span>
        </span>
        {!on && (
          <span className="text-sm text-fg-subtle max-sm:hidden">{t("scenarios.unchanged")}</span>
        )}
        {on && onRemove ? (
          <button type="button" onClick={onRemove} className={REMOVE_BUTTON}>
            {t("scenarios.removePart")}
          </button>
        ) : (
          action
        )}
      </div>
      {on && children && <div className="border-t border-line px-5 py-4">{children}</div>}
    </section>
  );
}

interface PartProps {
  draft: ScenarioUpdate;
  saved: Scenario;
  onChange: (next: ScenarioUpdate) => void;
}

type DataChoice = `TEMPLATE:${string}` | `SNAPSHOT:${string}` | "CURRENT";

/** Which records the project's requests get. */
export function DataSection({
  draft,
  saved,
  onChange,
  projectId,
}: PartProps & { projectId: string }) {
  const { t, i18n } = useTranslation();
  const snapshots = useSnapshots(projectId);
  const snapshotTitle = useSnapshotTitle();
  const data = draft.data;
  const value: DataChoice | "" = !data
    ? ""
    : data.source === "TEMPLATE"
      ? `TEMPLATE:${data.template ?? "EMPTY"}`
      : data.source === "SNAPSHOT"
        ? `SNAPSHOT:${data.snapshotId ?? ""}`
        : "CURRENT";
  const choose = (next: DataChoice) => {
    const [source, detail] = next.split(":");
    onChange({
      ...draft,
      data:
        source === "TEMPLATE"
          ? {
              source: "TEMPLATE",
              template: SCENARIO_TEMPLATES.find((template) => template === detail) ?? "EMPTY",
              snapshotId: null,
            }
          : source === "SNAPSHOT"
            ? { source: "SNAPSHOT", template: null, snapshotId: detail ?? null }
            : { source: "CURRENT", template: null, snapshotId: null },
    });
  };
  const options = [
    ...SCENARIO_TEMPLATES.map((template) => ({
      value: `TEMPLATE:${template}` as DataChoice,
      label: t(`scenarios.templates.${template}.name`),
    })),
    ...(snapshots.data ?? []).map((snapshot) => ({
      value: `SNAPSHOT:${snapshot.id}` as DataChoice,
      label: t("scenarios.data.fromSnapshot", { name: snapshotTitle(snapshot) }),
    })),
    { value: "CURRENT" as DataChoice, label: t("scenarios.data.copy") },
  ];
  const unchangedSinceSave =
    JSON.stringify(draft.data) ===
    JSON.stringify(
      saved.data && {
        source: saved.data.source,
        template: saved.data.template,
        snapshotId: saved.data.snapshotId,
      },
    );
  const description =
    data?.source === "TEMPLATE" && data.template
      ? t(`scenarios.templates.${data.template}.description`)
      : data?.source === "SNAPSHOT"
        ? t("scenarios.data.snapshotDescription")
        : t("scenarios.data.copyDescription");

  return (
    <Section
      part="data"
      on={data !== null}
      onRemove={() => onChange({ ...draft, data: null })}
      action={
        <button
          type="button"
          className={ADD_BUTTON}
          onClick={() =>
            onChange({
              ...draft,
              data: { source: "TEMPLATE", template: "EMPTY", snapshotId: null },
            })
          }
        >
          {t("scenarios.sections.data.add")}
        </button>
      }
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Select
          aria-label={t("scenarios.sections.data.title")}
          value={value || "TEMPLATE:EMPTY"}
          onValueChange={choose}
          options={options}
          className="sm:w-80"
        />
        <p className="text-sm text-fg-muted">
          {description}
          {unchangedSinceSave && saved.data && (
            <>
              {" "}
              <span className="text-fg-subtle tabular-nums">
                {t("scenarios.data.records", {
                  count: saved.data.recordCount,
                  value: saved.data.recordCount.toLocaleString(i18n.language),
                })}
              </span>
            </>
          )}
        </p>
      </div>
    </Section>
  );
}

const ERROR_STATUSES = ["500", "502", "503", "504"] as const;
const statusChoice = (status: number) =>
  ERROR_STATUSES.find((choice) => choice === String(status)) ?? "503";
const bad = (value: number, min: number, max: number) =>
  !Number.isFinite(value) || value < min || value > max;

function Labeled({ label, children, id }: { label: string; children: ReactNode; id: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm text-fg-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/** Network problems every request of the project's p-endpoints suffers. */
export function NetworkSection({ draft, onChange }: Omit<PartProps, "saved">) {
  const { t } = useTranslation();
  const ids = {
    latency: useId(),
    jitter: useId(),
    errors: useId(),
    timeouts: useId(),
    limit: useId(),
    offline: useId(),
    status: useId(),
  };
  const network = draft.network;
  const set = (patch: Partial<ScenarioNetwork>) =>
    onChange({ ...draft, network: { ...(network ?? CALM_NETWORK), ...patch } });

  return (
    <Section
      part="network"
      on={network !== null}
      onRemove={() => onChange({ ...draft, network: null })}
      action={
        <button
          type="button"
          className={ADD_BUTTON}
          onClick={() => onChange({ ...draft, network: { ...CALM_NETWORK, latencyMs: 800 } })}
        >
          {t("scenarios.sections.network.add")}
        </button>
      }
    >
      {network && (
        <div className="flex flex-col gap-5">
          <label htmlFor={ids.offline} className="flex items-center gap-3 text-sm">
            <Switch
              id={ids.offline}
              checked={network.offline}
              onCheckedChange={(offline) => set({ offline })}
            />
            <span className="flex flex-col">
              <span className="font-medium text-fg">{t("scenarios.network.offline")}</span>
              <span className="text-fg-muted">{t("scenarios.network.offlineHint")}</span>
            </span>
          </label>
          <fieldset
            disabled={network.offline}
            className="grid gap-4 transition-opacity disabled:opacity-50 sm:grid-cols-2 lg:grid-cols-3"
          >
            <legend className="sr-only">{t("scenarios.sections.network.title")}</legend>
            <Labeled id={ids.latency} label={t("scenarios.network.latency")}>
              <NumberInput
                id={ids.latency}
                value={network.latencyMs}
                onChange={(latencyMs) => set({ latencyMs })}
                min={0}
                max={30_000}
                step={100}
                unit="ms"
                invalid={bad(network.latencyMs, 0, 30_000)}
              />
            </Labeled>
            <Labeled id={ids.jitter} label={t("scenarios.network.jitter")}>
              <NumberInput
                id={ids.jitter}
                value={network.jitterMs}
                onChange={(jitterMs) => set({ jitterMs })}
                min={0}
                max={30_000}
                step={100}
                unit="ms"
                invalid={bad(network.jitterMs, 0, 30_000)}
              />
            </Labeled>
            <Labeled id={ids.timeouts} label={t("scenarios.network.timeouts")}>
              <NumberInput
                id={ids.timeouts}
                value={network.timeoutRate}
                onChange={(timeoutRate) => set({ timeoutRate })}
                min={0}
                max={100}
                unit="%"
                invalid={bad(network.timeoutRate, 0, 100)}
              />
            </Labeled>
            <Labeled id={ids.errors} label={t("scenarios.network.errors")}>
              <NumberInput
                id={ids.errors}
                value={network.errorRate}
                onChange={(errorRate) => set({ errorRate })}
                min={0}
                max={100}
                unit="%"
                invalid={bad(network.errorRate, 0, 100)}
              />
            </Labeled>
            <Labeled id={ids.status} label={t("scenarios.network.errorStatus")}>
              <Select
                id={ids.status}
                value={statusChoice(network.errorStatus)}
                onValueChange={(status) => set({ errorStatus: Number(status) })}
                options={ERROR_STATUSES.map((status) => ({
                  value: status,
                  label: t(`scenarios.network.statuses.${status}`),
                }))}
                disabled={network.offline}
              />
            </Labeled>
            <Labeled id={ids.limit} label={t("scenarios.network.rateLimit")}>
              <div className="flex items-center gap-3">
                <Switch
                  checked={network.rateLimitPerMinute !== null}
                  onCheckedChange={(on) => set({ rateLimitPerMinute: on ? 10 : null })}
                  aria-label={t("scenarios.network.rateLimitToggle")}
                />
                {network.rateLimitPerMinute !== null && (
                  <div className="min-w-0 flex-1">
                    <NumberInput
                      id={ids.limit}
                      value={network.rateLimitPerMinute}
                      onChange={(rateLimitPerMinute) => set({ rateLimitPerMinute })}
                      min={1}
                      max={10_000}
                      unit={t("scenarios.network.perMinute")}
                      invalid={bad(network.rateLimitPerMinute, 1, 10_000)}
                    />
                  </div>
                )}
              </div>
            </Labeled>
          </fieldset>
        </div>
      )}
    </Section>
  );
}

const AUTHS: readonly ScenarioAuth[] = ["UNAUTHORIZED", "EXPIRED", "FORBIDDEN"];

/** Every request refused as if access were missing, expired or not allowed. */
export function AccessSection({ draft, onChange }: Omit<PartProps, "saved">) {
  const { t } = useTranslation();
  return (
    <Section
      part="auth"
      on={draft.auth !== null}
      onRemove={() => onChange({ ...draft, auth: null })}
      action={
        <button
          type="button"
          className={ADD_BUTTON}
          onClick={() => onChange({ ...draft, auth: "UNAUTHORIZED" })}
        >
          {t("scenarios.sections.auth.add")}
        </button>
      }
    >
      {draft.auth && (
        <div className="flex flex-col gap-3">
          <div className="flex">
            <SegmentedControl
              legend={t("scenarios.sections.auth.title")}
              name="scenario-auth"
              value={draft.auth}
              onChange={(auth) => onChange({ ...draft, auth })}
              options={AUTHS.map((auth) => ({
                value: auth,
                label: t(`scenarios.auth.${auth}.short`),
              }))}
            />
          </div>
          <p className="text-sm text-fg-muted">{t(`scenarios.auth.${draft.auth}.description`)}</p>
        </div>
      )}
    </Section>
  );
}
