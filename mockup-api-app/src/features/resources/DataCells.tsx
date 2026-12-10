import { HoverCard, Popover } from "radix-ui";
import type { ReactNode, SyntheticEvent } from "react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { IconArrowRight, IconChevronDown } from "@/components/icons";
import { Skeleton } from "@/components/ui/Skeleton";
import { CodeViewer } from "@/features/endpoints/editor/CodeEditor";
import { cn } from "@/lib/cn";

import { useRecord, type ResourceSummary } from "./api";
import type { ResourceField } from "./resource-fields";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T/;
/** Fields a reference card shows of the record it points to. */
const CARD_FIELDS = 6;

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

/** Clicks inside a cell's own controls (or their portals) do not open the row's panel. */
const keepInCell = (event: SyntheticEvent) => event.stopPropagation();

const OVERLAY =
  "z-50 rounded-xl border border-line bg-surface shadow-overlay outline-none data-[state=open]:animate-pop-in";

/** A plain value, short: dates formatted, ids cut, long text truncated. */
function PlainValue({ value, field }: { value: unknown; field: ResourceField | undefined }) {
  const { t } = useTranslation();
  if (value === null || value === undefined) {
    return <span className="font-mono text-xs text-fg-subtle">null</span>;
  }
  if (typeof value === "boolean") {
    return (
      <span
        className={cn(
          "rounded-md px-1.5 py-0.5 font-mono text-xs",
          value ? "bg-success/10 text-success" : "bg-subtle text-fg-muted",
        )}
      >
        {String(value)}
      </span>
    );
  }
  if (Array.isArray(value)) return <>{t("resources.data.items", { count: value.length })}</>;
  if (typeof value === "object") return <>{`{ ${Object.keys(value).join(", ")} }`}</>;
  if (typeof value === "number") return <span className="font-mono tabular-nums">{value}</span>;
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (UUID.test(text)) {
    return (
      <span title={text} className="font-mono text-fg-muted">
        {text.slice(0, 8)}
      </span>
    );
  }
  if (field?.type === "DATE" && ISO_DATE.test(text) && !Number.isNaN(Date.parse(text))) {
    return (
      <span title={text} className="whitespace-nowrap text-fg-muted">
        {dateFormat.format(new Date(text))}
      </span>
    );
  }
  return (
    <span title={text.length > 40 ? text : undefined} className="block max-w-64 truncate">
      {text}
    </span>
  );
}

/**
 * An object or a list: a chip that looks pressable and opens its content, formatted, in a small
 * window, so it can be read without switching to the JSON view.
 */
function NestedValue({ value, column }: { value: object; column: string }) {
  const { t } = useTranslation();
  return (
    <Popover.Root>
      <Popover.Trigger
        onClick={keepInCell}
        aria-label={t("resources.data.showValue", { field: column })}
        className={cn(
          "inline-flex items-center gap-1 rounded-md bg-subtle py-0.5 pr-1 pl-1.5 font-mono text-xs text-fg-muted transition-colors",
          "hover:bg-line hover:text-fg focus-visible:outline-2 focus-visible:outline-brand data-[state=open]:bg-line data-[state=open]:text-fg",
        )}
      >
        <PlainValue value={value} field={undefined} />
        <IconChevronDown className="size-3" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          onClick={keepInCell}
          className={cn(OVERLAY, "w-80 max-w-[calc(100vw-2rem)] overflow-hidden")}
        >
          <p className="border-b border-line px-3 py-2 font-mono text-xs text-fg-muted">{column}</p>
          <CodeViewer
            value={JSON.stringify(value, null, 2)}
            language="json"
            label={column}
            maxHeight="18rem"
            wrap
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** What a reference card shows once open: the record it points to, or that it is missing. */
function ReferenceCard({
  projectId,
  target,
  recordId,
}: {
  projectId: string;
  target: ResourceSummary;
  recordId: string;
}) {
  const { t } = useTranslation();
  const record = useRecord(projectId, target.id, recordId);
  let body: ReactNode;
  if (record.isPending) {
    body = (
      <div className="flex flex-col gap-2 px-3 py-3">
        <Skeleton className="h-3.5 w-3/4 rounded" />
        <Skeleton className="h-3.5 w-1/2 rounded" />
        <Skeleton className="h-3.5 w-2/3 rounded" />
      </div>
    );
  } else if (!record.data) {
    body = (
      <p className="px-3 py-3 text-sm text-danger">
        {t("resources.data.referenceMissing", { name: target.name })}
      </p>
    );
  } else {
    const entries = Object.entries(record.data).slice(0, CARD_FIELDS);
    body = (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-3 py-3 text-xs">
        {entries.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="font-mono text-fg-subtle">{name}</dt>
            <dd className="min-w-0 truncate text-fg">
              <PlainValue value={value} field={undefined} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2">
        <span className="text-sm font-medium text-fg">{target.name}</span>
        <span className="font-mono text-xs text-fg-subtle">{target.basePath}</span>
      </div>
      {body}
      {record.data && (
        <Link
          to={`/app/projects/${projectId}/resources/${target.id}?tab=data&record=${encodeURIComponent(recordId)}`}
          className="flex items-center justify-between border-t border-line px-3 py-2 text-sm font-medium text-brand-text transition-colors hover:bg-subtle"
        >
          {t("resources.data.openReference")}
          <IconArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </>
  );
}

/**
 * A value that points to a record of another resource: underlined, and on hover (or focus) a card
 * with that record and a link to it.
 */
function ReferenceValue({
  value,
  projectId,
  target,
}: {
  value: string | number;
  projectId: string;
  target: ResourceSummary;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <HoverCard.Root open={open} onOpenChange={setOpen} openDelay={250} closeDelay={120}>
      <HoverCard.Trigger asChild>
        <button
          type="button"
          onClick={(event) => {
            keepInCell(event);
            setOpen(true);
          }}
          aria-label={t("resources.data.showReference", { name: target.name, id: value })}
          className="rounded-sm font-mono tabular-nums underline decoration-fg-subtle decoration-dotted underline-offset-4 transition-colors hover:text-brand-text hover:decoration-brand focus-visible:outline-2 focus-visible:outline-brand"
        >
          {typeof value === "string" && UUID.test(value) ? value.slice(0, 8) : value}
        </button>
      </HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={16}
          onClick={keepInCell}
          className={cn(OVERLAY, "w-72 overflow-hidden")}
        >
          <ReferenceCard projectId={projectId} target={target} recordId={String(value)} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

/**
 * A value as a table cell shows it: plain types told apart by their look, objects and lists that
 * open, and references that show the record they point to.
 */
export function Cell({
  value,
  field,
  column,
  projectId,
  siblings,
}: {
  value: unknown;
  field: ResourceField | undefined;
  column: string;
  projectId: string;
  siblings: readonly ResourceSummary[];
}) {
  if (value !== null && typeof value === "object") {
    return <NestedValue value={value} column={column} />;
  }
  const target = field?.references
    ? siblings.find((sibling) => sibling.basePath === field.references)
    : undefined;
  if (target && (typeof value === "string" || typeof value === "number")) {
    return <ReferenceValue value={value} projectId={projectId} target={target} />;
  }
  return <PlainValue value={value} field={field} />;
}
