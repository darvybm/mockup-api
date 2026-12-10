import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { IconArrowLeft, IconSuccess, IconWarning, IllustrationSearch } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { Switch } from "@/components/ui/Switch";
import { Textarea } from "@/components/ui/Textarea";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";

import { useSaveConnection, useTestConnection, type Connection } from "./api";
import {
  CATEGORIES,
  CONNECTORS,
  connectorOf,
  FIELDS,
  type Connector,
  type ConnectorCategory,
  type FieldKey,
} from "./catalog";
import { CATEGORY_ICONS } from "./category-icons";
import { ConnectorLogo } from "./ConnectorLogo";

type Values = Partial<Record<FieldKey, string | number | boolean>>;

/** Starting values: the saved settings, or each field's default for a new connection. */
function initialValues(connector: Connector, connection?: Connection): Values {
  const values: Values = {};
  for (const key of connector.fields) {
    const spec = FIELDS[key];
    if (spec.secret) continue;
    const saved = connection?.settings[key];
    if (saved !== undefined) values[key] = saved;
    else if (spec.defaultValue !== undefined) values[key] = spec.defaultValue;
  }
  return values;
}

/** How many services a category has. */
const countOf = (option: ConnectorCategory | "all") =>
  option === "all"
    ? CONNECTORS.length
    : CONNECTORS.filter((connector) => connector.category === option).length;

/** The services of a category, or matching a search across all of them. */
function CatalogStep({ onPick }: { onPick: (connector: Connector) => void }) {
  const { t } = useTranslation();
  const [category, setCategory] = useState<ConnectorCategory | "all">("all");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shown = CONNECTORS.filter((connector) =>
    needle
      ? connector.name.toLowerCase().includes(needle) ||
        t(`connectors.categories.${connector.category}`).toLowerCase().includes(needle)
      : category === "all" || connector.category === category,
  );

  return (
    <div className="grid gap-5 sm:h-[min(34rem,calc(100dvh-9rem))] sm:grid-cols-[13.5rem_minmax(0,1fr)]">
      <nav
        aria-label={t("connectors.catalog.categories")}
        className="hidden flex-col gap-0.5 overflow-y-auto sm:flex"
      >
        {(["all", ...CATEGORIES] as const).map((option) => {
          const Icon = option === "all" ? null : CATEGORY_ICONS[option];
          const active = !needle && category === option;
          return (
            <button
              key={option}
              type="button"
              aria-current={active || undefined}
              onClick={() => {
                setCategory(option);
                setQuery("");
              }}
              className={cn(
                "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors",
                active
                  ? "bg-subtle font-medium text-fg"
                  : "text-fg-muted hover:bg-subtle hover:text-fg",
              )}
            >
              {Icon ? (
                <Icon className="size-4 shrink-0 text-fg-subtle" aria-hidden />
              ) : (
                <span className="size-4 shrink-0" aria-hidden />
              )}
              <span className="min-w-0 flex-1 truncate">
                {option === "all"
                  ? t("connectors.catalog.all")
                  : t(`connectors.categories.${option}`)}
              </span>
              <span className="text-xs text-fg-subtle tabular-nums">{countOf(option)}</span>
            </button>
          );
        })}
      </nav>

      <div className="flex min-h-0 min-w-0 flex-col gap-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          label={t("connectors.catalog.search", { count: CONNECTORS.length })}
        />
        {shown.length === 0 ? (
          <EmptyState
            icon={IllustrationSearch}
            title={t("connectors.catalog.noResults")}
            className="py-10"
          />
        ) : (
          <ul className="-mx-1 grid min-h-0 auto-rows-min grid-cols-1 gap-2 overflow-y-auto px-1 pb-1 sm:grid-cols-2 md:grid-cols-3">
            {shown.map((connector) => (
              <li key={connector.kind}>
                <button
                  type="button"
                  onClick={() => onPick(connector)}
                  className="group flex h-full w-full items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-line-strong hover:bg-subtle/60"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-subtle text-fg-muted">
                    <ConnectorLogo connector={connector} color="hover" className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{connector.name}</span>
                    <span className="block truncate text-xs text-fg-subtle">
                      {t(`connectors.categories.${connector.category}`)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** One field of a service's connection, drawn from its shared spec. */
function SettingField({
  field,
  value,
  saved,
  onChange,
  invalid,
}: {
  field: FieldKey;
  value: string | number | boolean | undefined;
  /** For a secret: whether it already has a value, which stays unless something is written. */
  saved: boolean;
  onChange: (value: string | number | boolean) => void;
  invalid: boolean;
}) {
  const { t } = useTranslation();
  const spec = FIELDS[field];
  const label = t(`connectors.fields.${field}`);
  const placeholder = spec.secret && saved ? t("connectors.form.secretSaved") : spec.placeholder;

  if (spec.type === "switch") {
    return (
      <label className="flex h-10 items-center justify-between gap-3 text-sm font-medium sm:col-span-2">
        {label}
        <Switch checked={value === true} onCheckedChange={onChange} />
      </label>
    );
  }
  return (
    <div
      className={cn((spec.type === "textarea" || field === "connectionString") && "sm:col-span-2")}
    >
      <Field
        label={
          spec.required || spec.type === "select" ? label : t("connectors.form.optional", { label })
        }
        error={invalid ? t("connectors.form.required") : undefined}
      >
        {(control) =>
          spec.type === "select" ? (
            <Select
              {...control}
              value={String(value ?? spec.options?.[0] ?? "")}
              onValueChange={onChange}
              options={(spec.options ?? []).map((option) => ({ value: option, label: option }))}
            />
          ) : spec.type === "textarea" ? (
            <Textarea
              {...control}
              rows={4}
              value={typeof value === "string" ? value : ""}
              placeholder={placeholder}
              onChange={(event) => onChange(event.target.value)}
              className="font-mono text-xs"
              spellCheck={false}
            />
          ) : (
            <Input
              {...control}
              type={
                spec.type === "password" ? "password" : spec.type === "number" ? "number" : "text"
              }
              autoComplete={spec.secret ? "new-password" : "off"}
              value={typeof value === "boolean" ? "" : (value ?? "")}
              placeholder={placeholder}
              onChange={(event) =>
                onChange(
                  spec.type === "number" && event.target.value
                    ? event.target.valueAsNumber
                    : event.target.value,
                )
              }
              className={cn(spec.type !== "number" && "font-mono")}
              spellCheck={false}
            />
          )
        }
      </Field>
    </div>
  );
}

/** A service's connection: its name, the fields the service asks for, and a test. */
function FormStep({
  projectId,
  connector,
  connection,
  onBack,
  onDone,
}: {
  projectId: string;
  connector: Connector;
  connection?: Connection;
  onBack?: () => void;
  onDone: (connection: Connection) => void;
}) {
  const { t } = useTranslation();
  const save = useSaveConnection(projectId);
  const test = useTestConnection(projectId);
  const [savedId, setSavedId] = useState(connection?.id);
  const [name, setName] = useState(connection?.name ?? connector.name);
  const [values, setValues] = useState(() => initialValues(connector, connection));
  const [secrets, setSecrets] = useState<Values>({});
  const [secretsSet, setSecretsSet] = useState(connection?.secretsSet ?? []);
  const [showErrors, setShowErrors] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();

  const missing = useMemo(
    () =>
      new Set(
        connector.fields.filter((key) => {
          const spec = FIELDS[key];
          if (!spec.required) return false;
          if (spec.secret) return !secrets[key] && !secretsSet.includes(key);
          const value = values[key];
          return value === undefined || value === "";
        }),
      ),
    [connector, values, secrets, secretsSet],
  );
  const valid = Boolean(name.trim()) && missing.size === 0;

  const persist = async () => {
    const settings: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== "") settings[key] = value;
    }
    const written: Record<string, string> = {};
    for (const [key, value] of Object.entries(secrets)) {
      if (typeof value === "string" && value) written[key] = value;
    }
    const saved = await save.mutateAsync({
      id: savedId,
      body: { name: name.trim(), kind: connector.kind, settings, secrets: written },
    });
    setSavedId(saved.id);
    setSecretsSet(saved.secretsSet);
    setSecrets({});
    return saved;
  };

  const onTest = async () => {
    setShowErrors(true);
    if (!valid) return;
    setResult(undefined);
    const saved = await persist();
    const outcome = await test.mutateAsync(saved.id);
    setResult({ ok: outcome.ok, message: outcome.message });
  };

  const onSave = async () => {
    setShowErrors(true);
    if (!valid) return;
    const saved = await persist();
    toast.success(
      t(connection ? "connectors.toasts.updated" : "connectors.toasts.created"),
      saved.name,
    );
    onDone(saved);
  };

  const busy = save.isPending || test.isPending;

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void onSave();
      }}
    >
      <div className="flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label={t("connectors.catalog.back")}
            className="-ml-1.5 grid size-8 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
          >
            <IconArrowLeft className="size-4" aria-hidden />
          </button>
        )}
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-subtle">
          <ConnectorLogo connector={connector} color="always" className="size-[22px]" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{connector.name}</p>
          <p className="truncate text-xs text-fg-subtle">
            {t(`connectors.categories.${connector.category}`)}
          </p>
        </div>
      </div>

      <Field
        label={t("connectors.form.name")}
        error={showErrors && !name.trim() ? t("connectors.form.required") : undefined}
      >
        {(control) => (
          <Input
            {...control}
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">{t("connectors.form.credentials")}</legend>
        {connector.fields.map((field) => (
          <SettingField
            key={field}
            field={field}
            value={FIELDS[field].secret ? secrets[field] : values[field]}
            saved={secretsSet.includes(field)}
            invalid={showErrors && missing.has(field)}
            onChange={(value) => {
              setResult(undefined);
              if (FIELDS[field].secret) setSecrets((current) => ({ ...current, [field]: value }));
              else setValues((current) => ({ ...current, [field]: value }));
            }}
          />
        ))}
      </fieldset>

      {result && (
        <output
          className={cn(
            "flex items-start gap-2 rounded-xl px-3.5 py-3 text-sm",
            result.ok ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
          )}
        >
          {result.ok ? (
            <IconSuccess className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <IconWarning className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span className="min-w-0 break-words">{result.message}</span>
        </output>
      )}

      <div className="-mx-6 -mb-4 flex items-center gap-2 border-t border-line px-6 py-4">
        <Button variant="secondary" onClick={() => void onTest()} disabled={busy}>
          {test.isPending ? t("connectors.form.testing") : t("connectors.form.test")}
        </Button>
        <Button type="submit" className="ml-auto" disabled={busy}>
          {save.isPending && !test.isPending ? t("editor.saving") : t("editor.save")}
        </Button>
      </div>
    </form>
  );
}

/**
 * Creates a connection, picking the service from the catalog first, or edits one. `onDone` gets
 * the saved connection, so a destination can use one just made.
 */
export function ConnectionDialog({
  projectId,
  open,
  onOpenChange,
  connection,
  onDone,
}: {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  connection?: Connection;
  onDone?: (connection: Connection) => void;
}) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<Connector>();
  const editing = connection ? connectorOf(connection.kind) : undefined;
  const connector = editing ?? picked;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setPicked(undefined);
      }}
    >
      <DialogContent
        title={
          connection
            ? t("connectors.dialog.editTitle")
            : connector
              ? t("connectors.dialog.connectTitle", { service: connector.name })
              : t("connectors.dialog.newTitle")
        }
        className={cn(connector ? "max-w-xl" : "max-w-4xl", "sm:h-auto")}
      >
        {connector ? (
          <FormStep
            key={connector.kind}
            projectId={projectId}
            connector={connector}
            connection={connection}
            onBack={editing ? undefined : () => setPicked(undefined)}
            onDone={(saved) => {
              onDone?.(saved);
              onOpenChange(false);
              setPicked(undefined);
            }}
          />
        ) : (
          <div>
            <CatalogStep onPick={setPicked} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
