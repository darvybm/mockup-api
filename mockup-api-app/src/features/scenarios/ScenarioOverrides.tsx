import { useEffect, useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconPlus } from "@/components/icons";
import { MethodBadge } from "@/components/ui/Badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { useEndpoint, useEndpoints, type EndpointSummary } from "@/features/endpoints/api";
import { useStreams } from "@/features/streams/api";
import { useWebhooks } from "@/features/webhooks/api";

import type { ScenarioStreamOverride, ScenarioUpdate, ScenarioWebhookOverride } from "./api";
import { ADD_BUTTON, Section } from "./ScenarioSections";

interface OverrideProps {
  projectId: string;
  draft: ScenarioUpdate;
  onChange: (next: ScenarioUpdate) => void;
}

/** "Add" button that lists what can still be added to the part. */
function AddMenu({
  label,
  items,
  empty,
  onPick,
}: {
  label: string;
  items: { id: string; label: ReactNode }[];
  empty: string;
  onPick: (id: string) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={ADD_BUTTON}
        disabled={items.length === 0}
        title={items.length === 0 ? empty : undefined}
      >
        <IconPlus className="size-4 text-fg-subtle" aria-hidden />
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
        {items.map((item) => (
          <DropdownMenuItem key={item.id} onSelect={() => onPick(item.id)}>
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid size-9 shrink-0 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
    >
      <IconClose className="size-4" aria-hidden />
    </button>
  );
}

function Route({ endpoint }: { endpoint: Pick<EndpointSummary, "method" | "pathTemplate"> }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <MethodBadge method={endpoint.method} className="min-w-12" />
      <span className="truncate font-mono text-sm text-fg">{endpoint.pathTemplate}</span>
    </span>
  );
}

function EndpointRow({
  projectId,
  endpoint,
  responseId,
  onResponse,
  onRemove,
}: {
  projectId: string;
  endpoint: EndpointSummary;
  responseId: string;
  onResponse: (responseId: string) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const detail = useEndpoint(projectId, endpoint.id);
  const responses = detail.data?.responses;
  // A new row starts on the first response that is not the default: usually the error to test.
  useEffect(() => {
    if (responseId !== "" || !responses?.length) return;
    onResponse((responses.find((response) => !response.defaultResponse) ?? responses[0])!.id);
  }, [responseId, responses, onResponse]);
  const options = (responses ?? []).map((response) => ({
    value: response.id,
    label: `${response.statusCode} ${response.name}`,
  }));
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
      <span className="min-w-0 flex-1">
        <Route endpoint={endpoint} />
      </span>
      <span className="flex items-center gap-2">
        <span className="text-sm text-fg-muted">{t("scenarios.endpoints.answers")}</span>
        <Select
          aria-label={t("scenarios.endpoints.response", { route: endpoint.pathTemplate })}
          value={responseId}
          onValueChange={onResponse}
          options={options.length > 0 ? options : [{ value: responseId, label: "…" }]}
          disabled={!detail.isSuccess}
          size="sm"
          className="w-56"
        />
        <RemoveButton
          label={t("scenarios.endpoints.remove", { route: endpoint.pathTemplate })}
          onClick={onRemove}
        />
      </span>
    </li>
  );
}

/** p-endpoints that send one of their responses whatever their rules say. */
export function EndpointsSection({ projectId, draft, onChange }: OverrideProps) {
  const { t } = useTranslation();
  const endpoints = useEndpoints(projectId);
  const all = endpoints.data?.content ?? [];
  const byId = new Map(all.map((endpoint) => [endpoint.id, endpoint]));
  const listed = new Set(draft.endpoints.map((override) => override.endpointId));
  // The response is picked by the row once the endpoint's responses are known.
  const add = (endpointId: string) =>
    onChange({ ...draft, endpoints: [...draft.endpoints, { endpointId, responseId: "" }] });

  return (
    <Section
      part="endpoints"
      on={draft.endpoints.length > 0}
      action={
        <AddMenu
          label={t("scenarios.sections.endpoints.add")}
          empty={t("scenarios.endpoints.none")}
          items={all
            .filter((endpoint) => !listed.has(endpoint.id))
            .map((endpoint) => ({ id: endpoint.id, label: <Route endpoint={endpoint} /> }))}
          onPick={add}
        />
      }
    >
      <ul className="flex flex-col divide-y divide-line">
        {draft.endpoints.map((override, index) => {
          const endpoint = byId.get(override.endpointId);
          if (!endpoint) return null;
          return (
            <EndpointRow
              key={override.endpointId}
              projectId={projectId}
              endpoint={endpoint}
              responseId={override.responseId}
              onResponse={(responseId) =>
                onChange({
                  ...draft,
                  endpoints: draft.endpoints.map((other, at) =>
                    at === index ? { ...other, responseId } : other,
                  ),
                })
              }
              onRemove={() =>
                onChange({ ...draft, endpoints: draft.endpoints.filter((_, at) => at !== index) })
              }
            />
          );
        })}
      </ul>
    </Section>
  );
}

const SPEEDS = ["0.25", "0.5", "2", "5", "10"] as const;
const speedChoice = (speed: number) => SPEEDS.find((choice) => choice === String(speed)) ?? "2";

function Rate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-fg-muted">
        {label}
      </label>
      <div className="w-24">
        <NumberInput
          id={id}
          value={value}
          onChange={onChange}
          min={0}
          max={100}
          unit="%"
          invalid={!Number.isFinite(value) || value < 0 || value > 100}
        />
      </div>
    </div>
  );
}

/** Streams that pause, change pace or lose, repeat and shuffle events. */
export function StreamsSection({ projectId, draft, onChange }: OverrideProps) {
  const { t } = useTranslation();
  const streams = useStreams(projectId);
  const all = streams.data ?? [];
  const byId = new Map(all.map((stream) => [stream.id, stream]));
  const listed = new Set(draft.streams.map((override) => override.streamId));
  const update = (index: number, patch: Partial<ScenarioStreamOverride>) =>
    onChange({
      ...draft,
      streams: draft.streams.map((other, at) => (at === index ? { ...other, ...patch } : other)),
    });

  return (
    <Section
      part="streams"
      on={draft.streams.length > 0}
      action={
        <AddMenu
          label={t("scenarios.sections.streams.add")}
          empty={t("scenarios.streams.none")}
          items={all
            .filter((stream) => !listed.has(stream.id))
            .map((stream) => ({ id: stream.id, label: stream.name }))}
          onPick={(streamId) =>
            onChange({
              ...draft,
              streams: [
                ...draft.streams,
                {
                  streamId,
                  paused: false,
                  speed: 2,
                  dropRate: 0,
                  duplicateRate: 0,
                  disorderRate: 0,
                },
              ],
            })
          }
        />
      }
    >
      <ul className="flex flex-col divide-y divide-line">
        {draft.streams.map((override, index) => {
          const stream = byId.get(override.streamId);
          if (!stream) return null;
          return (
            <li key={override.streamId} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{stream.name}</span>
                  <span className="block truncate font-mono text-xs text-fg-subtle">
                    {stream.path}
                  </span>
                </span>
                <RemoveButton
                  label={t("scenarios.streams.remove", { name: stream.name })}
                  onClick={() =>
                    onChange({ ...draft, streams: draft.streams.filter((_, at) => at !== index) })
                  }
                />
              </div>
              <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                <label className="flex h-10 items-center gap-2 text-sm text-fg">
                  <Switch
                    checked={override.paused}
                    onCheckedChange={(paused) => update(index, { paused })}
                  />
                  {t("scenarios.streams.paused")}
                </label>
                {!override.paused && (
                  <>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-fg-muted">{t("scenarios.streams.speed")}</span>
                      <Select
                        aria-label={t("scenarios.streams.speed")}
                        value={speedChoice(override.speed)}
                        onValueChange={(speed) => update(index, { speed: Number(speed) })}
                        options={SPEEDS.map((speed) => ({
                          value: speed,
                          label: t(`scenarios.streams.speeds.${speed}`),
                        }))}
                        className="w-44"
                      />
                    </div>
                    <Rate
                      label={t("scenarios.streams.drop")}
                      value={override.dropRate}
                      onChange={(dropRate) => update(index, { dropRate })}
                    />
                    <Rate
                      label={t("scenarios.streams.duplicate")}
                      value={override.duplicateRate}
                      onChange={(duplicateRate) => update(index, { duplicateRate })}
                    />
                    <Rate
                      label={t("scenarios.streams.disorder")}
                      value={override.disorderRate}
                      onChange={(disorderRate) => update(index, { disorderRate })}
                    />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

/** Webhooks that pause, arrive late or arrive twice or out of order. */
export function WebhooksSection({ projectId, draft, onChange }: OverrideProps) {
  const { t } = useTranslation();
  const webhooks = useWebhooks(projectId);
  const all = webhooks.data ?? [];
  const byId = new Map(all.map((webhook) => [webhook.id, webhook]));
  const listed = new Set(draft.webhooks.map((override) => override.webhookId));
  const delayId = useId();
  const update = (index: number, patch: Partial<ScenarioWebhookOverride>) =>
    onChange({
      ...draft,
      webhooks: draft.webhooks.map((other, at) => (at === index ? { ...other, ...patch } : other)),
    });

  return (
    <Section
      part="webhooks"
      on={draft.webhooks.length > 0}
      action={
        <AddMenu
          label={t("scenarios.sections.webhooks.add")}
          empty={t("scenarios.webhooks.none")}
          items={all
            .filter((webhook) => !listed.has(webhook.id))
            .map((webhook) => ({ id: webhook.id, label: webhook.name }))}
          onPick={(webhookId) =>
            onChange({
              ...draft,
              webhooks: [
                ...draft.webhooks,
                { webhookId, paused: false, delayMs: 5000, duplicateRate: 0, disorderRate: 0 },
              ],
            })
          }
        />
      }
    >
      <ul className="flex flex-col divide-y divide-line">
        {draft.webhooks.map((override, index) => {
          const webhook = byId.get(override.webhookId);
          if (!webhook) return null;
          const seconds = override.delayMs / 1000;
          return (
            <li key={override.webhookId} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{webhook.name}</span>
                  <span className="block truncate font-mono text-xs text-fg-subtle">
                    {webhook.url}
                  </span>
                </span>
                <RemoveButton
                  label={t("scenarios.webhooks.remove", { name: webhook.name })}
                  onClick={() =>
                    onChange({ ...draft, webhooks: draft.webhooks.filter((_, at) => at !== index) })
                  }
                />
              </div>
              <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                <label className="flex h-10 items-center gap-2 text-sm text-fg">
                  <Switch
                    checked={override.paused}
                    onCheckedChange={(paused) => update(index, { paused })}
                  />
                  {t("scenarios.webhooks.paused")}
                </label>
                {!override.paused && (
                  <>
                    <div className="flex flex-col gap-1">
                      <label htmlFor={`${delayId}-${index}`} className="text-xs text-fg-muted">
                        {t("scenarios.webhooks.delay")}
                      </label>
                      <div className="w-28">
                        <NumberInput
                          id={`${delayId}-${index}`}
                          value={seconds}
                          onChange={(value) => update(index, { delayMs: Math.round(value * 1000) })}
                          min={0}
                          max={300}
                          unit="s"
                          invalid={!Number.isFinite(seconds) || seconds < 0 || seconds > 300}
                        />
                      </div>
                    </div>
                    <Rate
                      label={t("scenarios.webhooks.duplicate")}
                      value={override.duplicateRate}
                      onChange={(duplicateRate) => update(index, { duplicateRate })}
                    />
                    <Rate
                      label={t("scenarios.webhooks.disorder")}
                      value={override.disorderRate}
                      onChange={(disorderRate) => update(index, { disorderRate })}
                    />
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
