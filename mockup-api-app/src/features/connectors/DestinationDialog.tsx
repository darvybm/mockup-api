import { useState } from "react";
import { useTranslation } from "react-i18next";

import { IconCheck, IconPlus } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { HelpHint } from "@/components/ui/HelpHint";
import { Input } from "@/components/ui/Input";
import { NumberInput } from "@/components/ui/NumberInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import {
  COMPRESSIONS,
  RECORD_CHANGES,
  toDestinationRequest,
  useConnections,
  useSaveDestination,
  type Connection,
  type Destination,
  type DestinationOwner,
  type DestinationRequest,
  type RecordChange,
} from "./api";
import { connectorOf } from "./catalog";
import { ConnectionDialog } from "./ConnectionDialog";
import { ConnectorLogo } from "./ConnectorLogo";

const NO_KEY = "__none";
const NEW_CONNECTION = "__new";

function blank(connection: Connection | undefined, owner: DestinationOwner): DestinationRequest {
  const connector = connection ? connectorOf(connection.kind) : undefined;
  return {
    connectionId: connection?.id ?? "",
    enabled: true,
    target: "",
    format: connector?.formats[0] ?? "JSON",
    partitionKey: null,
    batchSize: connector?.batched ? 500 : 1,
    batchIntervalMs: connector?.batched ? 5000 : 0,
    compression: "NONE",
    applyChaos: false,
    operations: owner.kind === "resource" ? [...RECORD_CHANGES] : null,
  };
}

/** The form of a destination, once the connections are known. */
function DestinationForm({
  projectId,
  owner,
  fields,
  connections,
  destination,
  onDone,
}: {
  projectId: string;
  owner: DestinationOwner;
  fields: string[];
  connections: Connection[];
  destination?: Destination;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveDestination(projectId, owner);
  const [value, setValue] = useState<DestinationRequest>(() =>
    destination ? toDestinationRequest(destination) : blank(connections[0], owner),
  );
  const [connecting, setConnecting] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const connection = connections.find((candidate) => candidate.id === value.connectionId);
  const connector = connection ? connectorOf(connection.kind) : undefined;
  const set = (patch: Partial<DestinationRequest>) =>
    setValue((current) => ({ ...current, ...patch }));

  const pickConnection = (picked: Connection) => {
    const next = connectorOf(picked.kind);
    setValue((current) => ({
      ...current,
      connectionId: picked.id,
      format: next?.formats.includes(current.format)
        ? current.format
        : (next?.formats[0] ?? "JSON"),
      batchSize: next?.batched ? Math.max(current.batchSize, 100) : 1,
      batchIntervalMs: next?.batched ? current.batchIntervalMs || 5000 : 0,
      partitionKey: next?.partitioned ? current.partitionKey : null,
    }));
  };

  const targetMissing = !value.target.trim();
  const batchInvalid =
    Number.isNaN(value.batchSize) ||
    value.batchSize < 1 ||
    value.batchSize > 10_000 ||
    Number.isNaN(value.batchIntervalMs) ||
    value.batchIntervalMs < 0 ||
    value.batchIntervalMs > 300_000;

  const operations = value.operations ?? [];
  const toggleChange = (change: RecordChange) =>
    set({
      operations: RECORD_CHANGES.filter((candidate) =>
        candidate === change ? !operations.includes(change) : operations.includes(candidate),
      ),
    });
  const noChanges = owner.kind === "resource" && operations.length === 0;

  const onSave = () => {
    setShowErrors(true);
    if (!connection || targetMissing || batchInvalid || noChanges) return;
    save.mutate(
      { id: destination?.id, body: { ...value, target: value.target.trim() } },
      {
        onSuccess: () => {
          toast.success(
            t(
              destination
                ? "streams.destinations.toasts.updated"
                : "streams.destinations.toasts.created",
            ),
            `${connection.name}: ${value.target.trim()}`,
          );
          onDone();
        },
      },
    );
  };

  return (
    <>
      <form
        id="destination-form"
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <Field label={t("streams.destinations.form.connection")}>
          {(control) => (
            <Select
              {...control}
              value={value.connectionId}
              onValueChange={(id) => {
                if (id === NEW_CONNECTION) {
                  setConnecting(true);
                  return;
                }
                const picked = connections.find((candidate) => candidate.id === id);
                if (picked) pickConnection(picked);
              }}
              leadingIcon={
                connector && (
                  <ConnectorLogo connector={connector} color="always" className="size-4" />
                )
              }
              options={[
                ...connections.map((candidate) => ({
                  value: candidate.id,
                  label: `${candidate.name} (${connectorOf(candidate.kind)?.name ?? candidate.kind})`,
                })),
                { value: NEW_CONNECTION, label: t("streams.destinations.form.newConnection") },
              ]}
            />
          )}
        </Field>

        {connector && (
          <>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
              <Field
                label={t(`connectors.targets.${connector.target}`)}
                error={showErrors && targetMissing ? t("connectors.form.required") : undefined}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={value.target}
                    maxLength={200}
                    placeholder={connector.targetPlaceholder}
                    onChange={(event) => set({ target: event.target.value })}
                    className="font-mono"
                    spellCheck={false}
                  />
                )}
              </Field>
              <Field label={t("streams.destinations.form.format")}>
                {(control) => (
                  <Select
                    {...control}
                    value={value.format}
                    onValueChange={(format) => set({ format })}
                    options={connector.formats.map((format) => ({ value: format, label: format }))}
                  />
                )}
              </Field>
            </div>

            {connector.partitioned && (
              <Field
                label={t("streams.destinations.form.partitionKey")}
                hint={t("streams.destinations.form.partitionKeyHint")}
              >
                {(control) => (
                  <Select
                    {...control}
                    value={value.partitionKey ?? NO_KEY}
                    onValueChange={(key) => set({ partitionKey: key === NO_KEY ? null : key })}
                    options={[
                      { value: NO_KEY, label: t("streams.destinations.form.noPartitionKey") },
                      ...fields.map((field) => ({ value: field, label: field })),
                    ]}
                  />
                )}
              </Field>
            )}

            {owner.kind === "resource" && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">
                  {t("connectors.destinations.changes")}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {RECORD_CHANGES.map((change) => {
                    const on = operations.includes(change);
                    return (
                      <label
                        key={change}
                        className={cn(
                          "flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm transition-colors",
                          "has-focus-visible:outline-2 has-focus-visible:outline-brand",
                          on
                            ? "border-brand bg-brand/6 font-medium text-fg"
                            : "border-line text-fg-muted hover:border-line-strong hover:text-fg",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggleChange(change)}
                          className="sr-only"
                        />
                        <IconCheck
                          aria-hidden
                          className={cn("size-4 text-brand", !on && "invisible")}
                        />
                        {t(`connectors.destinations.change.${change}`)}
                      </label>
                    );
                  })}
                </div>
                {showErrors && noChanges && (
                  <p className="text-xs text-danger">{t("connectors.destinations.noChanges")}</p>
                )}
              </fieldset>
            )}

            {connector.batched && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={t("streams.destinations.form.batchSize")}>
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={value.batchSize}
                      min={1}
                      max={10_000}
                      unit={t("streams.destinations.form.events")}
                      invalid={showErrors && batchInvalid}
                      onChange={(batchSize) => set({ batchSize })}
                    />
                  )}
                </Field>
                <Field label={t("streams.destinations.form.batchInterval")}>
                  {(control) => (
                    <NumberInput
                      id={control.id}
                      value={value.batchIntervalMs / 1000}
                      min={0}
                      max={300}
                      unit="s"
                      invalid={showErrors && batchInvalid}
                      onChange={(seconds) => set({ batchIntervalMs: Math.round(seconds * 1000) })}
                    />
                  )}
                </Field>
                <Field label={t("streams.destinations.form.compression")}>
                  {(control) => (
                    <Select
                      {...control}
                      value={value.compression}
                      onValueChange={(compression) => set({ compression })}
                      options={COMPRESSIONS.map((compression) => ({
                        value: compression,
                        label:
                          compression === "NONE"
                            ? t("streams.destinations.form.noCompression")
                            : compression,
                      }))}
                    />
                  )}
                </Field>
              </div>
            )}

            {owner.kind !== "resource" && (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="destination-chaos" className="text-sm font-medium">
                    {t("streams.destinations.form.applyChaos")}
                  </label>
                  <HelpHint label={t("streams.destinations.form.applyChaos")}>
                    {owner.kind === "webhook"
                      ? t("connectors.destinations.webhookChaosHelp")
                      : t("streams.destinations.form.applyChaosHelp")}
                  </HelpHint>
                </div>
                <Switch
                  id="destination-chaos"
                  checked={value.applyChaos}
                  onCheckedChange={(applyChaos) => set({ applyChaos })}
                />
              </div>
            )}
          </>
        )}
      </form>

      <ConnectionDialog
        projectId={projectId}
        open={connecting}
        onOpenChange={setConnecting}
        onDone={pickConnection}
      />
    </>
  );
}

/** Adds a place a stream's events, a resource's changes or a webhook's deliveries go, or edits one. */
export function DestinationDialog({
  projectId,
  owner,
  fields,
  open,
  onOpenChange,
  destination,
}: {
  projectId: string;
  owner: DestinationOwner;
  /** Fields whose value can group what is sent, for services that partition. */
  fields: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  destination?: Destination;
}) {
  const { t } = useTranslation();
  const connections = useConnections(projectId);
  const [connecting, setConnecting] = useState(false);
  const none = connections.data?.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t(
          destination
            ? "streams.destinations.dialog.editTitle"
            : "streams.destinations.dialog.newTitle",
        )}
        description={none ? t("streams.destinations.dialog.noConnections") : undefined}
        footer={
          none ? (
            <>
              <DialogClose asChild>
                <Button variant="ghost">{t("common.cancel")}</Button>
              </DialogClose>
              <Button onClick={() => setConnecting(true)}>
                <IconPlus className="size-4" aria-hidden />
                {t("streams.destinations.dialog.connectService")}
              </Button>
            </>
          ) : (
            <>
              <DialogClose asChild>
                <Button variant="ghost">{t("common.cancel")}</Button>
              </DialogClose>
              <Button type="submit" form="destination-form" disabled={!connections.data}>
                {destination ? t("editor.save") : t("streams.destinations.add")}
              </Button>
            </>
          )
        }
      >
        {connections.data && connections.data.length > 0 && (
          <DestinationForm
            projectId={projectId}
            owner={owner}
            fields={fields}
            connections={connections.data}
            destination={destination}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
      <ConnectionDialog projectId={projectId} open={connecting} onOpenChange={setConnecting} />
    </Dialog>
  );
}
