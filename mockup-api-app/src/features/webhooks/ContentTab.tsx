import type { EditorView } from "@uiw/react-codemirror";
import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCode,
  IconDelete,
  IconDuplicate,
  IconGrip,
  IconPlus,
  IconSend,
  IconSuccess,
  IconWarning,
  TabBody,
  TabHeaders,
  TabRules,
} from "@/components/icons";
import { HelpHint } from "@/components/ui/HelpHint";
import { PairsEditor } from "@/components/ui/PairsEditor";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Select } from "@/components/ui/Select";
import { Tooltip } from "@/components/ui/Tooltip";
import { CodeEditor } from "@/features/endpoints/editor/CodeEditor";
import { operatorNeedsValue, RULE_OPERATORS } from "@/features/endpoints/editor/endpoint-form";
import type { Schemas } from "@/lib/api/client";
import { cn } from "@/lib/cn";

import type { WebhookTrigger } from "./api";
import { ContentPreview } from "./ContentPreview";
import { useTriggerSample } from "./use-trigger-sample";
import {
  CONTENT_LIMITS,
  contentProblems,
  pathsOf,
  ruleHolds,
  templateIsJson,
  templateOf,
  valueAt,
  variablesOf,
  variantFor,
  VISUAL_ENVELOPES,
  type ContentProblem,
  type WebhookRule,
  type WebhookVariant,
} from "./webhook-content";

type Content = Schemas["WebhookContent"];
type Envelope = Schemas["WebhookEnvelope"];

const ACTION =
  "grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:bg-subtle hover:text-fg disabled:opacity-30";
const INPUT =
  "h-10 rounded-xl border bg-surface px-3 text-sm outline-none transition-colors focus:border-brand";

const newRule = (): WebhookRule => ({
  id: crypto.randomUUID(),
  key: "",
  operator: "EQUALS",
  value: "",
});

/** One card of the editor, titled with an icon, as in the endpoint editor. */
function Card({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: typeof TabBody;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-surface p-5 shadow-card">
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        <Icon className="size-[18px] shrink-0 text-fg-muted" aria-hidden />
        <h3 className="text-sm font-semibold">{title}</h3>
        {aside && <div className="ml-auto flex flex-wrap items-center gap-2">{aside}</div>}
      </div>
      {children}
    </section>
  );
}

function FieldError({ children }: { children: ReactNode }) {
  return children ? <p className="text-xs text-danger">{children}</p> : null;
}

/**
 * The webhook's own content and its variants as tabs: the default first, then the variants in
 * the order they are checked (drag one by its grip to change it; an earlier one wins).
 */
function VariantTabs({
  variants,
  selected,
  onSelect,
  onAdd,
  onMove,
  flagged,
  matched,
}: {
  variants: WebhookVariant[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  onAdd: () => void;
  onMove: (from: number, to: number) => void;
  /** Tabs with something to fix: variant ids, null for the default. */
  flagged: ReadonlySet<string | null>;
  /** The tab the example sends, as a dot on it. */
  matched: string | null;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const endDrag = () => {
    setDragging(null);
    setOver(null);
  };
  const tabs: { id: string | null; name: string }[] = [
    { id: null, name: t("webhooks.content.default") },
    ...variants.map((variant) => ({ id: variant.id, name: variant.name })),
  ];

  return (
    <div
      role="tablist"
      aria-label={t("webhooks.content.variants")}
      className="flex flex-wrap items-center gap-2"
    >
      {tabs.map((tab, index) => {
        const isSelected = tab.id === selected;
        const variantIndex = index - 1;
        const conditional = tab.id !== null;
        const dropHere = dragging !== null && over === variantIndex && dragging !== variantIndex;
        return (
          <button
            key={tab.id ?? "default"}
            type="button"
            role="tab"
            aria-selected={isSelected}
            draggable={conditional}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", String(variantIndex));
              setDragging(variantIndex);
            }}
            onDragEnd={endDrag}
            onDragOver={(event) => {
              if (!conditional || dragging === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (over !== variantIndex) setOver(variantIndex);
            }}
            onDragLeave={() => over === variantIndex && setOver(null)}
            onDrop={(event) => {
              event.preventDefault();
              if (dragging !== null) onMove(dragging, variantIndex);
              endDrag();
            }}
            onClick={() => onSelect(tab.id)}
            className={cn(
              "group relative flex h-11 max-w-72 items-center gap-2.5 rounded-xl border pr-3.5 text-sm transition-colors",
              conditional ? "pl-1.5" : "pl-3.5",
              isSelected
                ? "border-fg bg-fg text-canvas"
                : "border-line bg-surface text-fg hover:border-line-strong",
              dragging === variantIndex && conditional && "opacity-40",
            )}
          >
            {dropHere && (
              <span
                aria-hidden
                className={cn(
                  "absolute inset-y-1 w-1 rounded-full bg-brand",
                  dragging > variantIndex ? "-left-[7px]" : "-right-[7px]",
                )}
              />
            )}
            {conditional && (
              <IconGrip
                className={cn(
                  "-mr-1 size-4 shrink-0 cursor-grab transition-colors",
                  isSelected ? "text-canvas/50" : "text-fg-subtle/60 group-hover:text-fg-subtle",
                )}
                aria-label={t("webhooks.content.dragHint")}
              />
            )}
            <span className="truncate font-medium">{tab.name || t("editor.untitled")}</span>
            {conditional && (
              <span
                className={cn(
                  "shrink-0 font-mono text-[11px]",
                  isSelected ? "text-canvas/60" : "text-fg-subtle",
                )}
              >
                #{index}
              </span>
            )}
            {matched === tab.id && (
              <Tooltip content={t("webhooks.content.preview.thisOne")}>
                <span
                  aria-label={t("webhooks.content.preview.thisOne")}
                  className="size-2 shrink-0 rounded-full bg-success"
                />
              </Tooltip>
            )}
            {flagged.has(tab.id) && (
              <IconWarning className="size-4 shrink-0 text-warning" aria-hidden />
            )}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onAdd}
        disabled={variants.length >= CONTENT_LIMITS.variants}
        className="flex h-11 items-center gap-2 rounded-xl border-[1.5px] border-dashed border-line-strong px-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg disabled:opacity-50"
      >
        <IconPlus className="size-4" aria-hidden />
        {t("webhooks.content.addVariant")}
      </button>
    </div>
  );
}

/** A variant's rules: when it is sent instead of the webhook's own event. */
function RulesCard({
  variant,
  onChange,
  data,
  problems,
}: {
  variant: WebhookVariant;
  onChange: (variant: WebhookVariant) => void;
  data: Record<string, unknown>;
  problems: ContentProblem[];
}) {
  const { t } = useTranslation();
  const listId = `webhook-paths-${variant.id}`;
  const setRule = (id: string, patch: Partial<WebhookRule>) =>
    onChange({
      ...variant,
      rules: variant.rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
    });
  const errorOf = (rule: string, at: "ruleKey" | "ruleValue") => {
    const problem = problems.find(
      (candidate) => candidate.at === at && "rule" in candidate && candidate.rule === rule,
    );
    if (!problem) return undefined;
    if (problem.at === "ruleKey") return t("webhooks.content.errors.jsonPath");
    return problem.at === "ruleValue" && problem.regex
      ? t("webhooks.content.errors.regex")
      : t("errors.required");
  };

  return (
    <Card
      icon={TabRules}
      title={t("editor.rules.title")}
      aside={
        <HelpHint label={t("webhooks.content.rules.helpLabel")}>
          {t("webhooks.content.rules.help")}
        </HelpHint>
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <span className="mr-2 rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-fg tabular-nums">
          {t("editor.rules.count", { count: variant.rules.length, max: CONTENT_LIMITS.rules })}
        </span>
        {t("webhooks.content.rules.useWhen")}
        <span className="inline-flex rounded-xl bg-subtle p-1">
          {(["ALL", "ANY"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={variant.matchMode === mode}
              onClick={() => onChange({ ...variant, matchMode: mode })}
              className={cn(
                "rounded-lg px-3 py-1 text-sm transition-colors",
                variant.matchMode === mode
                  ? "bg-surface font-medium text-fg shadow-card"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {t(`editor.rules.mode.${mode}`)}
            </button>
          ))}
        </span>
        {t("editor.rules.ofTheRules")}
      </div>

      <datalist id={listId}>
        {pathsOf(data).map((path) => (
          <option key={path} value={path}>
            {path}
          </option>
        ))}
      </datalist>

      {variant.rules.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t("webhooks.content.rules.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {variant.rules.map((rule, index) => {
            const keyError = errorOf(rule.id, "ruleKey");
            const valueError = errorOf(rule.id, "ruleValue");
            const actual = rule.key ? valueAt(data, rule.key) : null;
            const holds = rule.key !== "" && ruleHolds(rule, data);
            return (
              <li key={rule.id} className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-2">
                  <span className="w-6 shrink-0 text-center text-xs font-medium text-fg-subtle">
                    {index === 0
                      ? t("editor.rules.if")
                      : t(variant.matchMode === "ALL" ? "editor.rules.and" : "editor.rules.or")}
                  </span>
                  <input
                    value={rule.key}
                    onChange={(event) => setRule(rule.id, { key: event.target.value })}
                    list={listId}
                    aria-label={t("webhooks.content.rules.key")}
                    aria-invalid={Boolean(keyError)}
                    placeholder="$.amount"
                    spellCheck={false}
                    className={cn(
                      "h-9 w-44 rounded-lg border bg-surface px-3 font-mono text-sm outline-none focus:border-brand",
                      keyError ? "border-danger" : "border-line",
                    )}
                  />
                  <Select
                    aria-label={t("editor.rules.operator")}
                    value={rule.operator}
                    onValueChange={(operator) => setRule(rule.id, { operator })}
                    options={RULE_OPERATORS.map((option) => ({
                      value: option,
                      label: t(`editor.rules.operators.${option}`),
                    }))}
                    className="h-9 w-40 rounded-lg"
                  />
                  {operatorNeedsValue(rule.operator) && (
                    <input
                      value={rule.value ?? ""}
                      onChange={(event) => setRule(rule.id, { value: event.target.value })}
                      aria-label={t("editor.rules.value")}
                      aria-invalid={Boolean(valueError)}
                      placeholder={rule.operator === "REGEX" ? "99$" : "usd"}
                      spellCheck={false}
                      className={cn(
                        "h-9 min-w-28 flex-1 rounded-lg border bg-surface px-3 font-mono text-sm outline-none focus:border-brand",
                        valueError ? "border-danger" : "border-line",
                      )}
                    />
                  )}
                  {rule.key !== "" && (
                    <Tooltip
                      content={
                        actual === null
                          ? t("webhooks.content.rules.missing", { key: rule.key })
                          : t("webhooks.content.rules.actual", { key: rule.key, value: actual })
                      }
                    >
                      <span
                        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the tooltip needs focus to be read
                        tabIndex={0}
                        aria-label={t(
                          holds ? "webhooks.content.rules.holds" : "webhooks.content.rules.fails",
                        )}
                        className={cn(
                          "ml-auto grid size-8 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand/40",
                          holds ? "text-success" : "text-fg-subtle/60",
                        )}
                      >
                        <IconSuccess className="size-4" aria-hidden />
                      </span>
                    </Tooltip>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...variant,
                        rules: variant.rules.filter((candidate) => candidate.id !== rule.id),
                      })
                    }
                    aria-label={t("editor.rules.remove")}
                    className={cn(
                      "grid size-8 place-items-center rounded-lg text-fg-subtle transition-colors hover:bg-subtle hover:text-danger",
                      rule.key === "" && "ml-auto",
                    )}
                  >
                    <IconClose className="size-4" aria-hidden />
                  </button>
                </div>
                {(keyError ?? valueError) && (
                  <p className="px-9 text-xs text-danger">{keyError ?? valueError}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={() => onChange({ ...variant, rules: [...variant.rules, newRule()] })}
        disabled={variant.rules.length >= CONTENT_LIMITS.rules}
        className="inline-flex h-9 w-fit items-center gap-2 rounded-xl border border-dashed border-line-strong px-3.5 text-sm font-medium text-fg-muted transition-colors hover:border-brand hover:text-fg disabled:opacity-50"
      >
        <IconPlus className="size-4" aria-hidden />
        {t("editor.rules.add")}
      </button>
    </Card>
  );
}

/** A body template in the code editor, with its variables one click away and a JSON check. */
function TemplateEditor({
  value,
  onChange,
  data,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  data: Record<string, unknown>;
  error?: string;
}) {
  const { t } = useTranslation();
  const view = useRef<EditorView | null>(null);
  const valid = templateIsJson(value);
  const variables = variablesOf(data);
  const insert = (variable: string) => {
    const editor = view.current;
    if (!editor) return;
    const { from, to } = editor.state.selection.main;
    editor.dispatch({
      changes: { from, to, insert: variable },
      selection: { anchor: from + variable.length },
    });
    editor.focus();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 flex items-center gap-2 text-xs font-medium text-fg-muted">
          {t("editor.body.variables")}
          <HelpHint label={t("editor.body.variablesHelpLabel")}>
            {t("webhooks.content.body.variablesHelp", { open: "{{" })}
          </HelpHint>
        </span>
        {variables.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => insert(`{{${name}}}`)}
            title={t("editor.body.insert")}
            className="rounded-full border border-line-strong px-2.5 py-1 font-mono text-[11px] text-fg-muted transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand-text"
          >
            {`{{${name}}}`}
          </button>
        ))}
      </div>
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border bg-surface transition-colors focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--color-brand-soft)]",
          error ? "border-danger" : "border-line-strong hover:border-fg-subtle",
        )}
      >
        <div className="flex h-10 items-center gap-3 border-b border-line bg-canvas px-3 text-xs">
          {valid ? (
            <span className="flex items-center gap-1.5 font-medium text-success">
              <IconSuccess className="size-4" aria-hidden />
              {t("editor.body.validJson")}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-danger">
              <IconWarning className="size-4" aria-hidden />
              {t("editor.body.invalidJson")}
            </span>
          )}
        </div>
        <CodeEditor
          value={value}
          onChange={onChange}
          onReady={(editor) => {
            view.current = editor;
          }}
          language="json"
          errorMessage={t("editor.body.invalidHere")}
          variables={variables.map((name) => ({
            name,
            detail: t("webhooks.content.body.variable"),
          }))}
          label={t("webhooks.content.body.title")}
          invalid={Boolean(error)}
        />
      </div>
      <FieldError>{error}</FieldError>
    </div>
  );
}

/** How the body is wrapped, as radio cards: the standard envelope or the bare data. */
function EnvelopeCards({
  value,
  onChange,
}: {
  value: Envelope;
  onChange: (envelope: (typeof VISUAL_ENVELOPES)[number]) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="sr-only">{t("webhooks.content.body.envelope")}</legend>
      {VISUAL_ENVELOPES.map((envelope) => {
        const selected = envelope === value;
        return (
          <label
            key={envelope}
            className={cn(
              "flex cursor-pointer flex-col gap-1 rounded-xl border px-3.5 py-3 transition-colors",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand",
              selected ? "border-brand bg-brand-soft/40" : "border-line hover:border-line-strong",
            )}
          >
            <input
              type="radio"
              name="webhook-envelope"
              value={envelope}
              checked={selected}
              onChange={() => onChange(envelope)}
              className="sr-only"
            />
            <span className="text-sm font-medium text-fg">
              {t(`webhooks.content.envelopes.${envelope}.label`)}
            </span>
            <span className="font-mono text-[11px] text-fg-muted">
              {t(`webhooks.content.envelopes.${envelope}.shape`)}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

/** The data a manual send carries, as JSON; kept as typed and saved once it reads as an object. */
function ManualDataCard({
  data,
  onChange,
}: {
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(() => JSON.stringify(data, null, 2));
  const parsed = objectOf(text);
  // Discarding the changes resets the text to what is saved.
  const shown =
    JSON.stringify(parsed ?? null) === JSON.stringify(data) || parsed === null
      ? text
      : JSON.stringify(data, null, 2);
  const valid = objectOf(shown) !== null;

  return (
    <Card
      icon={IconSend}
      title={t("webhooks.content.manual.title")}
      aside={
        <HelpHint label={t("webhooks.content.manual.helpLabel")}>
          {t("webhooks.content.manual.help")}
        </HelpHint>
      }
    >
      <div
        className={cn(
          "flex flex-col overflow-hidden rounded-xl border bg-surface transition-colors focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--color-brand-soft)]",
          valid ? "border-line-strong hover:border-fg-subtle" : "border-danger",
        )}
      >
        <div className="flex h-10 items-center gap-3 border-b border-line bg-canvas px-3 text-xs">
          {valid ? (
            <span className="flex items-center gap-1.5 font-medium text-success">
              <IconSuccess className="size-4" aria-hidden />
              {t("editor.body.validJson")}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 font-medium text-danger">
              <IconWarning className="size-4" aria-hidden />
              {t("webhooks.content.manual.invalid")}
            </span>
          )}
        </div>
        <CodeEditor
          value={shown}
          onChange={(next) => {
            setText(next);
            const object = objectOf(next);
            if (object) onChange(object);
          }}
          language="json"
          errorMessage={t("editor.body.invalidHere")}
          variables={[]}
          label={t("webhooks.content.manual.title")}
          invalid={!valid}
        />
      </div>
    </Card>
  );
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The text as a JSON object, or null when it is not one. */
function objectOf(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

/** The named header rows, as the map that is saved. */
const named = (rows: [string, string][]) =>
  Object.fromEntries(rows.filter(([name]) => name.trim() !== "").map(([n, v]) => [n.trim(), v]));

/** Extra headers, kept as rows while typed and saved as a map of the named ones. */
function HeadersCard({
  headers,
  onChange,
}: {
  headers: Record<string, string>;
  onChange: (headers: Record<string, string>) => void;
}) {
  const { t } = useTranslation();
  const [pairs, setPairs] = useState<[string, string][]>(() => Object.entries(headers));
  // Discarding the changes, or anything else that changes the saved headers, resets the rows.
  const rows =
    JSON.stringify(named(pairs)) === JSON.stringify(headers) ? pairs : Object.entries(headers);
  const count = Object.keys(headers).length;

  return (
    <Card
      icon={TabHeaders}
      title={t("webhooks.content.headers.title")}
      aside={
        <>
          <span className="rounded-lg bg-subtle px-2.5 py-1 text-xs font-medium text-fg tabular-nums">
            {t("editor.headers.count", { count, max: CONTENT_LIMITS.headers })}
          </span>
          <HelpHint label={t("webhooks.content.headers.helpLabel")}>
            {t("webhooks.content.headers.help")}
          </HelpHint>
        </>
      }
    >
      <PairsEditor
        pairs={rows}
        onChange={(next) => {
          setPairs(next.slice(0, CONTENT_LIMITS.headers));
          onChange(named(next.slice(0, CONTENT_LIMITS.headers)));
        }}
        namePlaceholder="X-Tenant-Id"
        addLabel={t("editor.headers.add")}
        removeLabel={t("editor.headers.remove")}
      />
    </Card>
  );
}

/**
 * What the webhook sends: its event, the variants that send another one when their rules hold,
 * the body and the extra headers; beside them, the request as it reaches the app.
 */
export function ContentTab({
  content,
  onChange,
  trigger,
  projectId,
  request,
  showErrors,
}: {
  content: Content;
  onChange: (content: Content) => void;
  trigger: WebhookTrigger;
  projectId: string;
  /** What the preview needs besides the content. */
  request: Omit<Parameters<typeof ContentPreview>[0], "content" | "sample" | "selected">;
  /** Whether a save was tried, so the fields to fix are marked. */
  showErrors: boolean;
}) {
  const { t } = useTranslation();
  const sample = useTriggerSample(projectId, trigger, content.manualData);
  const [selectedId, setSelected] = useState<string | null>(null);
  // The template written by hand, kept while trying the visual envelopes in this visit.
  const draft = useRef<string | null>(null);
  const lastVisual = useRef<Envelope>(
    content.envelope === "CUSTOM" ? "STANDARD" : content.envelope,
  );

  const variant = content.variants.find((candidate) => candidate.id === selectedId) ?? null;
  const problems = showErrors ? contentProblems(content) : [];
  const flagged = new Set(
    problems.map((problem) => ("variant" in problem ? problem.variant : null)),
  );
  const mine = problems.filter((problem) =>
    variant
      ? "variant" in problem && problem.variant === variant.id
      : !("variant" in problem) || problem.variant === null,
  );
  const has = (at: ContentProblem["at"]) => mine.some((problem) => problem.at === at);
  const matched = variantFor(content, sample.data)?.id ?? null;

  const setVariant = (next: WebhookVariant) =>
    onChange({
      ...content,
      variants: content.variants.map((candidate) => (candidate.id === next.id ? next : candidate)),
    });
  const addVariant = (from?: WebhookVariant) => {
    const created: WebhookVariant = from
      ? {
          ...structuredClone(from),
          id: crypto.randomUUID(),
          name: t("webhooks.content.copyOf", { name: from.name }),
          rules: from.rules.map((rule) => ({ ...rule, id: crypto.randomUUID() })),
        }
      : {
          id: crypto.randomUUID(),
          name: t("webhooks.content.newVariant"),
          matchMode: "ALL",
          rules: [newRule()],
          eventType: content.eventType,
          body: null,
        };
    onChange({ ...content, variants: [...content.variants, created] });
    setSelected(created.id);
  };
  const moveVariant = (from: number, to: number) => {
    if (to < 0 || to >= content.variants.length || from === to) return;
    const variants = [...content.variants];
    const [moved] = variants.splice(from, 1);
    if (moved) variants.splice(to, 0, moved);
    onChange({ ...content, variants });
  };
  const index = variant ? content.variants.indexOf(variant) : -1;

  const code = content.envelope === "CUSTOM";
  const setMode = (mode: "visual" | "code") => {
    if (mode === "code" && !code) {
      onChange({
        ...content,
        envelope: "CUSTOM",
        body: draft.current ?? templateOf(content.envelope),
      });
    } else if (mode === "visual" && code) {
      draft.current = content.body;
      onChange({ ...content, envelope: lastVisual.current, body: null });
    }
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
      <div className="flex min-w-0 flex-col gap-4">
        <VariantTabs
          variants={content.variants}
          selected={variant?.id ?? null}
          onSelect={setSelected}
          onAdd={() => addVariant()}
          onMove={moveVariant}
          flagged={flagged}
          matched={matched}
        />

        {/* The event: what it is called, and for a variant, its name and place. */}
        <section className="flex flex-wrap items-end gap-3 rounded-2xl bg-surface p-5 shadow-card">
          {variant && (
            <label className="flex min-w-48 flex-1 flex-col gap-1.5">
              <span className="text-xs font-medium text-fg-muted">
                {t("webhooks.content.variantName")}
              </span>
              <input
                value={variant.name}
                onChange={(event) => setVariant({ ...variant, name: event.target.value })}
                maxLength={100}
                autoComplete="off"
                aria-invalid={has("variantName")}
                className={cn(
                  INPUT,
                  "text-[15px] font-medium",
                  has("variantName") ? "border-danger" : "border-line",
                )}
              />
              <FieldError>{has("variantName") && t("errors.required")}</FieldError>
            </label>
          )}
          <label className="flex min-w-56 flex-[1.4] flex-col gap-1.5">
            <span className="flex items-center gap-1 text-xs font-medium text-fg-muted">
              {t("webhooks.content.eventType")}
            </span>
            <input
              value={variant ? variant.eventType : content.eventType}
              onChange={(event) =>
                variant
                  ? setVariant({ ...variant, eventType: event.target.value })
                  : onChange({ ...content, eventType: event.target.value })
              }
              maxLength={100}
              autoComplete="off"
              spellCheck={false}
              placeholder="payment_intent.succeeded"
              aria-invalid={has(variant ? "variantEventType" : "eventType")}
              className={cn(
                INPUT,
                "font-mono",
                has(variant ? "variantEventType" : "eventType") ? "border-danger" : "border-line",
              )}
            />
            <FieldError>
              {has(variant ? "variantEventType" : "eventType") &&
                t("webhooks.content.errors.eventType")}
            </FieldError>
          </label>
          {variant && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  moveVariant(index, index - 1);
                }}
                disabled={index <= 0}
                aria-label={t("webhooks.content.moveUp")}
                title={t("webhooks.content.moveUp")}
                className={ACTION}
              >
                <IconChevronLeft className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => moveVariant(index, index + 1)}
                disabled={index >= content.variants.length - 1}
                aria-label={t("webhooks.content.moveDown")}
                title={t("webhooks.content.moveDown")}
                className={ACTION}
              >
                <IconChevronRight className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => addVariant(variant)}
                disabled={content.variants.length >= CONTENT_LIMITS.variants}
                aria-label={t("webhooks.content.duplicate")}
                title={t("webhooks.content.duplicate")}
                className={ACTION}
              >
                <IconDuplicate className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange({
                    ...content,
                    variants: content.variants.filter((candidate) => candidate.id !== variant.id),
                  });
                  setSelected(content.variants[index - 1]?.id ?? null);
                }}
                aria-label={t("webhooks.content.remove")}
                title={t("webhooks.content.remove")}
                className="grid size-10 place-items-center rounded-xl border border-line text-fg-muted transition-colors hover:border-danger/40 hover:bg-danger/10 hover:text-danger"
              >
                <IconDelete className="size-4" aria-hidden />
              </button>
            </div>
          )}
        </section>

        {!variant && trigger.kind === "MANUAL" && (
          <ManualDataCard
            data={content.manualData}
            onChange={(manualData) => onChange({ ...content, manualData })}
          />
        )}

        {variant && (
          <RulesCard variant={variant} onChange={setVariant} data={sample.data} problems={mine} />
        )}

        {variant ? (
          <Card
            icon={TabBody}
            title={t("webhooks.content.body.title")}
            aside={
              <SegmentedControl
                legend={t("webhooks.content.body.title")}
                name={`variant-body-${variant.id}`}
                value={variant.body === null ? "same" : "own"}
                onChange={(mode) =>
                  setVariant({
                    ...variant,
                    body:
                      mode === "same"
                        ? null
                        : code
                          ? (content.body ?? templateOf("STANDARD"))
                          : templateOf(content.envelope),
                  })
                }
                options={[
                  { value: "same", label: t("webhooks.content.body.same") },
                  { value: "own", label: t("webhooks.content.body.own"), icon: IconCode },
                ]}
              />
            }
          >
            {variant.body === null ? (
              <p className="text-sm text-fg-muted">{t("webhooks.content.body.sameHint")}</p>
            ) : (
              <TemplateEditor
                value={variant.body}
                onChange={(body) => setVariant({ ...variant, body })}
                data={sample.data}
                error={has("body") ? t("webhooks.content.errors.body") : undefined}
              />
            )}
          </Card>
        ) : (
          <Card
            icon={TabBody}
            title={t("webhooks.content.body.title")}
            aside={
              <SegmentedControl
                legend={t("webhooks.content.body.title")}
                name="webhook-body-mode"
                value={code ? "code" : "visual"}
                onChange={setMode}
                options={[
                  { value: "visual", label: t("webhooks.content.body.visual") },
                  { value: "code", label: t("webhooks.content.body.code"), icon: IconCode },
                ]}
              />
            }
          >
            {code ? (
              <TemplateEditor
                value={content.body ?? ""}
                onChange={(body) => onChange({ ...content, body })}
                data={sample.data}
                error={has("body") ? t("webhooks.content.errors.body") : undefined}
              />
            ) : (
              <EnvelopeCards
                value={content.envelope}
                onChange={(envelope) => {
                  lastVisual.current = envelope;
                  draft.current = null;
                  onChange({ ...content, envelope });
                }}
              />
            )}
          </Card>
        )}

        {!variant && (
          <HeadersCard
            headers={content.headers}
            onChange={(headers) => onChange({ ...content, headers })}
          />
        )}
      </div>

      <ContentPreview {...request} content={content} sample={sample} selected={variant} />
    </div>
  );
}
