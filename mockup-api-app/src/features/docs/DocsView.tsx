import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { IconPlay, NavEndpoints, NavResources, NavStreams, NavWebhooks } from "@/components/icons";
import { ICONS, isIconKey } from "@/components/icons/catalog";
import { CopyButton } from "@/components/ui/CopyButton";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { METHOD_SOFT } from "@/features/endpoints/endpoint-styles";
import type { SnippetRequest } from "@/features/endpoints/request-snippet";
import type { ResourceField } from "@/features/resources/resource-fields";
import { triggerLabel } from "@/features/webhooks/webhook-format";
import { cn } from "@/lib/cn";

import {
  sectionsOf,
  type DocItem,
  type DocOperation,
  type Docs,
  type DocSection,
  type HttpOperation,
  type StreamOperation,
  type WebhookOperation,
} from "./docs-model";
import { httpSnippet, LANGUAGES, requestOf, streamSnippet, type Language } from "./snippets";

const SECTION_ICONS = {
  resources: NavResources,
  endpoints: NavEndpoints,
  streams: NavStreams,
  webhooks: NavWebhooks,
} as const;

const LANGUAGE_KEY = "mockupapi:docs-language";
const SOFT = new Map<string, string>(Object.entries(METHOD_SOFT));
const pretty = (value: unknown) =>
  typeof value === "string" ? value : JSON.stringify(value, null, 2);

function readLanguage(): Language {
  const saved = globalThis.localStorage?.getItem(LANGUAGE_KEY);
  return LANGUAGES.find((language) => language === saved) ?? "curl";
}

/** A method or channel tag: GET, POST... in their colors, SSE or WS for streams. */
function MethodTag({ method }: { method: string }) {
  const soft = SOFT.get(method);
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center rounded-md px-2 font-mono text-[11px] font-semibold",
        soft ?? "bg-subtle text-fg-muted",
      )}
    >
      {method}
    </span>
  );
}

/** Fields as a table: name, type and whether it always comes; nested ones under their parent. */
function FieldsTable({ fields }: { fields: ResourceField[] }) {
  const { t } = useTranslation();
  const rows: { path: string; field: ResourceField }[] = [];
  const walk = (list: ResourceField[], prefix: string, depth: number) => {
    for (const field of list) {
      const path = prefix ? `${prefix}.${field.name}` : field.name;
      rows.push({ path, field });
      if (depth < 2 && field.type === "OBJECT") walk(field.fields ?? [], path, depth + 1);
      if (depth < 2 && field.type === "ARRAY" && field.items?.type === "OBJECT") {
        walk(field.items.fields ?? [], `${path}[]`, depth + 1);
      }
    }
  };
  walk(fields, "", 0);
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-line">
          {rows.map(({ path, field }) => (
            <tr key={path}>
              <td className="py-2 pr-3 pl-4 align-top font-mono text-[13px] whitespace-nowrap text-fg">
                {path}
              </td>
              <td className="px-3 py-2 align-top text-fg-muted">
                {t(`resources.types.${field.type}`)}
                {field.generator === "oneOf" && field.args.length > 0 && (
                  <span className="block font-mono text-xs text-fg-subtle">
                    {field.args.slice(0, 6).join(" | ")}
                  </span>
                )}
              </td>
              <td className="py-2 pr-4 pl-3 text-right align-top text-xs text-fg-subtle">
                {field.required ? t("docs.required") : t("docs.optional")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
    </div>
  );
}

/** The code panel of an operation: language tabs, the snippet and, for HTTP, a way to try it. */
function CodePanel({
  code,
  language,
  onLanguage,
  action,
}: {
  code: string;
  language: Language;
  onLanguage: (language: Language) => void;
  action?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex items-center gap-1 border-b border-line px-2 py-1.5">
        <div
          role="tablist"
          aria-label={t("docs.language")}
          className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto"
        >
          {LANGUAGES.map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={option === language}
              onClick={() => onLanguage(option)}
              className={cn(
                "h-7 shrink-0 rounded-md px-2.5 text-xs font-medium transition-colors",
                option === language ? "bg-subtle text-fg" : "text-fg-muted hover:text-fg",
              )}
            >
              {t(`docs.languages.${option}`)}
            </button>
          ))}
        </div>
        <CopyButton value={code} label={t("docs.copy")} />
        {action}
      </div>
      <CodeViewer
        value={code}
        language="text"
        label={t("docs.request")}
        maxHeight="18rem"
        frameless
        wrap
      />
    </div>
  );
}

/** Examples of what comes back, one tab per status; or what came back when it was tried. */
function ResponsePanel({
  responses,
  tried,
  onBack,
  title,
}: {
  responses: { status: number; example?: unknown }[];
  tried: { status: number; ms: number; body: string } | null;
  onBack: () => void;
  /** A label in place of the status tabs, as for a stream's example event. */
  title?: string;
}) {
  const { t } = useTranslation();
  const withBody = responses.filter((response) => response.example !== undefined);
  const [picked, setPicked] = useState(0);
  const current = withBody[Math.min(picked, withBody.length - 1)];
  if (!tried && !current) return null;
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
      <div className="flex min-h-10 items-center gap-1 border-b border-line px-2 py-1.5">
        {tried ? (
          <>
            <span
              className={cn(
                "px-2 font-mono text-xs font-semibold tabular-nums",
                tried.status < 400 ? "text-success" : "text-danger",
              )}
            >
              {t("docs.tryResult", { status: tried.status || "—", ms: tried.ms })}
            </span>
            <button
              type="button"
              onClick={onBack}
              className="ml-auto h-7 rounded-md px-2.5 text-xs text-fg-muted hover:bg-subtle hover:text-fg"
            >
              {t("docs.tryAgain")}
            </button>
          </>
        ) : title ? (
          <span className="px-2 text-xs font-medium text-fg-muted">{title}</span>
        ) : (
          <div
            role="tablist"
            aria-label={t("docs.response")}
            className="flex min-w-0 gap-0.5 overflow-x-auto"
          >
            {withBody.map((response, index) => (
              <button
                // oxlint-disable-next-line react/no-array-index-key -- two responses can share a status
                key={`${response.status}-${index}`}
                type="button"
                role="tab"
                aria-selected={index === picked}
                onClick={() => setPicked(index)}
                className={cn(
                  "h-7 shrink-0 rounded-md px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors",
                  index === picked ? "bg-subtle text-fg" : "text-fg-muted hover:text-fg",
                )}
              >
                {response.status}
              </button>
            ))}
          </div>
        )}
      </div>
      <CodeViewer
        value={tried ? tried.body : pretty(current?.example)}
        language="json"
        label={t("docs.response")}
        maxHeight="20rem"
        frameless
      />
    </div>
  );
}

/** Sends a request and times it; a failure to reach the server comes back as status 0. */
async function send(request: SnippetRequest, failed: string) {
  const started = performance.now();
  const elapsed = () => Math.round(performance.now() - started);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
    });
    const text = await response.text();
    let body = text;
    try {
      body = JSON.stringify(JSON.parse(text), null, 2);
    } catch {
      // Not JSON: shown as it came.
    }
    return { status: response.status, ms: elapsed(), body };
  } catch {
    return { status: 0, ms: elapsed(), body: failed };
  }
}

function HttpArticle({
  operation,
  baseUrl,
  language,
  onLanguage,
}: {
  operation: HttpOperation;
  baseUrl: string;
  language: Language;
  onLanguage: (language: Language) => void;
}) {
  const { t } = useTranslation();
  const request = requestOf(operation, baseUrl);
  const [tried, setTried] = useState<{ status: number; ms: number; body: string } | null>(null);
  const [trying, setTrying] = useState(false);

  const tryIt = async () => {
    setTrying(true);
    setTried(await send(request, t("docs.tryFailed")));
    setTrying(false);
  };

  return (
    <Article
      operation={operation}
      tag={operation.method}
      path={operation.path}
      code={
        <>
          <CodePanel
            code={httpSnippet(language, request)}
            language={language}
            onLanguage={onLanguage}
            action={
              <button
                type="button"
                disabled={trying}
                onClick={() => void tryIt()}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-brand px-2.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                <IconPlay className="size-3.5" aria-hidden />
                {trying ? t("docs.trying") : t("docs.try")}
              </button>
            }
          />
          <ResponsePanel
            responses={operation.responses}
            tried={tried}
            onBack={() => setTried(null)}
          />
        </>
      }
    >
      {operation.params.length > 0 && (
        <Block title={t("docs.params")}>
          <ul className="divide-y divide-line rounded-xl border border-line text-sm">
            {operation.params.map((param) => (
              <li key={`${param.in}-${param.name}`} className="flex flex-col gap-0.5 px-4 py-2.5">
                <span className="flex items-baseline gap-2">
                  <code className="font-mono text-[13px] text-fg">{param.name}</code>
                  <span className="text-xs text-fg-subtle">
                    {param.in === "path" ? "path" : "query"}, {param.type.toLowerCase()}
                  </span>
                </span>
                <span className="text-fg-muted">{param.description}</span>
              </li>
            ))}
          </ul>
        </Block>
      )}
      {operation.body !== null && (
        <Block title={t("docs.body")}>
          {Object.keys(operation.body).length > 0 ? (
            <CodeViewer
              value={pretty(operation.body)}
              language="json"
              label={t("docs.body")}
              maxHeight="14rem"
            />
          ) : (
            <p className="text-sm text-fg-muted">{t("docs.bodyFree")}</p>
          )}
        </Block>
      )}
      <Block title={t("docs.responses")}>
        <ul className="flex flex-col gap-1.5 text-sm">
          {operation.responses.map((response, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- two responses can share a status
            <li key={`${response.status}-${index}`} className="flex gap-3">
              <span
                className={cn(
                  "w-9 shrink-0 font-mono text-[13px] font-semibold tabular-nums",
                  response.status < 400 ? "text-success" : "text-danger",
                )}
              >
                {response.status}
              </span>
              <span className="text-fg-muted">{response.description}</span>
            </li>
          ))}
        </ul>
      </Block>
    </Article>
  );
}

function StreamArticle({
  operation,
  baseUrl,
  language,
  onLanguage,
}: {
  operation: StreamOperation;
  baseUrl: string;
  language: Language;
  onLanguage: (language: Language) => void;
}) {
  const { t } = useTranslation();
  return (
    <Article
      operation={operation}
      tag={operation.channel === "SSE" ? "SSE" : "WS"}
      path={operation.path}
      code={
        <>
          <CodePanel
            code={streamSnippet(language, operation, baseUrl)}
            language={language}
            onLanguage={onLanguage}
          />
          <ResponsePanel
            responses={[{ status: 200, example: operation.sample }]}
            tried={null}
            onBack={() => undefined}
            title={t("docs.streams.event")}
          />
        </>
      }
    >
      <p className="text-sm text-fg-muted">
        {t("docs.streams.rate", {
          value: new Intl.NumberFormat("es").format(operation.eventsPerMinute),
        })}
      </p>
    </Article>
  );
}

function WebhookArticle({ operation, docs }: { operation: WebhookOperation; docs: Docs }) {
  const { t } = useTranslation();
  const { trigger } = operation;
  const names = {
    resource:
      trigger.kind === "RESOURCE"
        ? docs.resources.find((resource) => resource.basePath === trigger.resourcePath)?.name
        : undefined,
    stream:
      trigger.kind === "STREAM"
        ? (docs.streams.find((stream) => stream.id === trigger.streamId)?.name ?? null)
        : undefined,
  };
  const headers = [
    `${operation.method} /tu-ruta HTTP/1.1`,
    "Content-Type: application/json",
    ...(operation.signature ? [`${operation.signature.header}: <firma>`] : []),
  ];
  const raw = `${headers.join("\n")}\n\n${pretty(operation.sample)}`;
  return (
    <Article
      operation={operation}
      tag={operation.method}
      path={operation.eventType}
      code={
        <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface">
          <div className="flex min-h-10 items-center justify-between gap-2 border-b border-line px-3 py-1.5">
            <span className="text-xs font-medium text-fg-muted">{t("docs.webhooks.arrives")}</span>
            <CopyButton value={raw} label={t("docs.copy")} />
          </div>
          <CodeViewer
            value={raw}
            language="text"
            label={t("docs.webhooks.arrives")}
            maxHeight="24rem"
            frameless
          />
        </div>
      }
    >
      <Block title={t("docs.webhooks.when")}>
        <p className="text-sm text-fg-muted">{triggerLabel(trigger, names, t)}</p>
      </Block>
      <p className="text-sm text-fg-muted">
        {operation.signature
          ? t("docs.webhooks.signature", { header: operation.signature.header })
          : t("docs.webhooks.unsigned")}
      </p>
    </Article>
  );
}

/**
 * An item with a single operation (an endpoint, a stream, a webhook) shows as that operation
 * alone: the item's heading takes the operation's place and the item's fields go inside.
 */
const SingleItem = createContext<{ lead: ReactNode | null; fields: ResourceField[] }>({
  lead: null,
  fields: [],
});

/** One operation: its explanation in the middle and its code on the right, side by side. */
function Article({
  operation,
  tag,
  path,
  code,
  children,
}: {
  operation: DocOperation;
  tag: string;
  path: string;
  code: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const auth = operation.kind === "http" ? operation.auth : null;
  const { lead, fields } = useContext(SingleItem);
  return (
    <article
      id={operation.id}
      className="grid scroll-mt-20 gap-6 border-t border-line py-8 first:border-t-0 first:pt-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:gap-10"
    >
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-col gap-2">
          {lead ?? <h4 className="text-base font-semibold">{operation.title}</h4>}
          <p className="flex min-w-0 items-center gap-2">
            <MethodTag method={tag} />
            <code className="truncate font-mono text-sm text-fg">{path}</code>
          </p>
          {operation.description && (
            <p className="text-sm leading-relaxed text-fg-muted">{operation.description}</p>
          )}
          {auth && (
            <p className="text-sm text-fg-muted">
              {t(`docs.auth.${auth.type}`, { header: auth.apiKeyHeader ?? "X-API-Key" })}
            </p>
          )}
        </div>
        {children}
        {lead && fields.length > 0 && (
          <Block title={t("docs.fields")}>
            <FieldsTable fields={fields} />
          </Block>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3 xl:sticky xl:top-20 xl:self-start">{code}</div>
    </article>
  );
}

function ItemSection({
  item,
  docs,
  baseUrl,
  language,
  onLanguage,
}: {
  item: DocItem;
  docs: Docs;
  baseUrl: string;
  language: Language;
  onLanguage: (language: Language) => void;
}) {
  const { t } = useTranslation();
  const Icon = isIconKey(item.icon) ? ICONS[item.icon] : null;
  const heading = (
    <h3
      id={`${item.id}-title`}
      className="flex items-center gap-2.5 text-xl font-bold tracking-tight"
    >
      {Icon && <Icon className="size-5 text-fg-subtle" aria-hidden />}
      {item.title}
    </h3>
  );
  const articles = item.operations.map((operation) =>
    operation.kind === "http" ? (
      <HttpArticle
        key={operation.id}
        operation={operation}
        baseUrl={baseUrl}
        language={language}
        onLanguage={onLanguage}
      />
    ) : operation.kind === "stream" ? (
      <StreamArticle
        key={operation.id}
        operation={operation}
        baseUrl={baseUrl}
        language={language}
        onLanguage={onLanguage}
      />
    ) : (
      <WebhookArticle key={operation.id} operation={operation} docs={docs} />
    ),
  );
  if (item.operations.length === 1) {
    return (
      <section id={item.id} aria-labelledby={`${item.id}-title`} className="scroll-mt-20">
        <SingleItem value={{ lead: heading, fields: item.fields }}>{articles}</SingleItem>
      </section>
    );
  }
  return (
    <section
      id={item.id}
      aria-labelledby={`${item.id}-title`}
      className="flex scroll-mt-20 flex-col gap-5"
    >
      {heading}
      {item.fields.length > 0 && (
        <Block title={t("docs.fields")}>
          <FieldsTable fields={item.fields} />
        </Block>
      )}
      <div className="flex flex-col">{articles}</div>
    </section>
  );
}

/** The index on the left: each section and its pieces, jumping to them. */
function DocsIndex({ sections }: { sections: DocSection[] }) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("docs.index")}
      className="sticky top-20 hidden max-h-[calc(100dvh-6rem)] overflow-y-auto pr-2 lg:block"
    >
      <ul className="flex flex-col gap-5 text-sm">
        <li>
          <a href="#overview" className="font-medium text-fg hover:text-brand-text">
            {t("docs.overview")}
          </a>
        </li>
        {sections.map((section) => {
          const Icon = SECTION_ICONS[section.key];
          return (
            <li key={section.key} className="flex flex-col gap-1.5">
              <a
                href={`#${section.key}`}
                className="flex items-center gap-2 font-medium text-fg hover:text-brand-text"
              >
                <Icon className="size-4 text-fg-subtle" aria-hidden />
                {t(`docs.sections.${section.key}`)}
              </a>
              <ul className="flex flex-col gap-1 border-l border-line pl-3">
                {section.items.map((item) => (
                  <li key={item.id}>
                    <a href={`#${item.id}`} className="block truncate text-fg-muted hover:text-fg">
                      {item.title}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * A project's API docs in three columns: an index, the explanation of each route, stream and
 * webhook, and its code examples with a way to try them. Shared by the project page and the
 * public one.
 */
export function DocsView({ docs, baseUrl }: { docs: Docs; baseUrl: string }) {
  const { t } = useTranslation();
  const sections = useMemo(() => sectionsOf(docs, t), [docs, t]);
  const [language, setLanguage] = useState<Language>(readLanguage);
  const pick = (next: Language) => {
    setLanguage(next);
    globalThis.localStorage?.setItem(LANGUAGE_KEY, next);
  };
  const auth = docs.project.auth;

  return (
    <div className="grid gap-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <DocsIndex sections={sections} />
      <div className="flex min-w-0 flex-col gap-14">
        <section
          id="overview"
          aria-labelledby="overview-title"
          className="flex scroll-mt-20 flex-col gap-4"
        >
          <h2 id="overview-title" className="text-2xl font-bold tracking-tight">
            {t("docs.overview")}
          </h2>
          {docs.project.description && (
            <p className="max-w-2xl leading-relaxed text-fg-muted">{docs.project.description}</p>
          )}
          <div className="grid max-w-3xl gap-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-line bg-surface p-4">
              <span className="text-sm font-medium">{t("docs.baseUrl")}</span>
              <span className="flex min-w-0 items-center gap-1">
                <code className="truncate font-mono text-sm text-fg-muted">{baseUrl}</code>
                <CopyButton value={baseUrl} label={t("docs.baseUrl")} />
              </span>
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl border border-line bg-surface p-4">
              <span className="text-sm font-medium">{t("docs.authTitle")}</span>
              <span className="text-sm text-fg-muted">
                {t(`docs.auth.${auth.type}`, { header: auth.apiKeyHeader ?? "X-API-Key" })}
              </span>
            </div>
          </div>
        </section>

        {sections.map((section) => {
          const Icon = SECTION_ICONS[section.key];
          return (
            <section
              key={section.key}
              id={section.key}
              aria-labelledby={`${section.key}-title`}
              className="flex scroll-mt-20 flex-col gap-10"
            >
              <h2
                id={`${section.key}-title`}
                className="flex items-center gap-2.5 text-2xl font-bold tracking-tight"
              >
                <Icon className="size-6 text-fg-subtle" aria-hidden />
                {t(`docs.sections.${section.key}`)}
              </h2>
              {section.items.map((item) => (
                <ItemSection
                  key={item.id}
                  item={item}
                  docs={docs}
                  baseUrl={baseUrl}
                  language={language}
                  onLanguage={pick}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
