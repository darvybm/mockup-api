import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconRefresh } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent } from "@/components/ui/Dialog";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { Table, TableCell, TableHead, TableHeaderCell, TableRow } from "@/components/ui/Table";
import type { FieldType } from "@/features/resources/resource-fields";
import { cn } from "@/lib/cn";

import { useStreamSources } from "./api";
import { countPinned, pinValue, unpinValue } from "./source-links";
import type { StreamEmitter } from "./stream-emitter";

/** A column of the table: a trait, or where a live value starts. */
interface Column {
  name: string;
  label: string;
  type: FieldType;
  /** Objects and lists are shown, not edited. */
  editable: boolean;
}

/** How a value reads in its cell. */
const display = (value: unknown) =>
  value === undefined || value === null
    ? ""
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

/** What was typed, as a value of the column's type; null when it is not one. */
function parse(text: string, type: FieldType): unknown {
  const trimmed = text.trim();
  if (type === "NUMBER" || type === "INTEGER") {
    const number = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(number)) return null;
    return type === "INTEGER" ? Math.round(number) : number;
  }
  if (type === "BOOLEAN") return trimmed === "true" ? true : trimmed === "false" ? false : null;
  return trimmed === "" ? null : trimmed;
}

/**
 * One value of one source: typed over to set it by hand for that source, with a way back to the
 * drawn one when it was.
 */
function SourceCell({
  value,
  column,
  pinned,
  label,
  unpinLabel,
  onPin,
  onUnpin,
}: {
  value: unknown;
  column: Column;
  pinned: boolean;
  label: string;
  unpinLabel: string;
  onPin: (value: unknown) => void;
  onUnpin: () => void;
}) {
  const shown = display(value);
  const commit = (text: string) => {
    if (text === shown) return;
    const next = parse(text, column.type);
    if (next !== null) onPin(next);
  };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") {
      event.currentTarget.value = shown;
      event.currentTarget.blur();
    }
  };

  if (!column.editable) {
    return <span className="block truncate px-2.5 font-mono text-xs text-fg-muted">{shown}</span>;
  }
  return (
    <span
      className={cn(
        "flex h-8 items-center rounded-lg transition-colors",
        pinned ? "bg-brand-soft/70 text-brand-text" : "hover:bg-subtle",
      )}
    >
      <input
        // A new value from the server, or one set by hand, starts the cell over.
        key={shown}
        defaultValue={shown}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={keys}
        aria-label={label}
        inputMode={column.type === "NUMBER" || column.type === "INTEGER" ? "decimal" : undefined}
        className={cn(
          "h-full w-full min-w-0 rounded-lg bg-transparent px-2.5 text-sm tabular-nums outline-none focus:bg-surface focus:ring-2 focus:ring-brand/40",
          pinned && "font-medium",
        )}
      />
      {pinned && (
        <button
          type="button"
          onClick={onUnpin}
          aria-label={unpinLabel}
          title={unpinLabel}
          className="mr-1 grid size-6 shrink-0 place-items-center rounded-md text-brand-text/70 transition-colors hover:bg-brand-soft hover:text-brand-text"
        >
          <IconClose className="size-3.5" aria-hidden />
        </button>
      )}
    </span>
  );
}

/**
 * Every source of a stream as it would be: its id, its traits and where each live value starts.
 * They are drawn on their own; typing over a value sets it by hand for that source, and drawing
 * again keeps what was set.
 */
export function SourcesDialog({
  projectId,
  emitter,
  count,
  open,
  onOpenChange,
  onChange,
}: {
  projectId: string;
  emitter: StreamEmitter;
  count: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (patch: Pick<StreamEmitter, "pinned"> | Pick<StreamEmitter, "seed">) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const sources = useStreamSources(
    projectId,
    { emitter, entityCount: count, query, page, size },
    open,
  );
  const columns: Column[] = [
    ...emitter.traits.map((trait) => ({
      name: trait.name,
      label: trait.name,
      type: trait.type,
      editable: trait.type !== "OBJECT" && trait.type !== "ARRAY",
    })),
    ...emitter.state.map((value) => ({
      name: value.name,
      label: t("streams.emitter.sources.startsAt", { name: value.name }),
      type: (value.decimals === 0 ? "INTEGER" : "NUMBER") as FieldType,
      editable: true,
    })),
  ];
  const pinnedCount = countPinned(emitter, count);
  const rows = sources.data?.content ?? [];
  const total = sources.data?.totalElements ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t("streams.emitter.sources.title", { count })}
        description={t("streams.emitter.sources.help")}
        className="max-w-5xl"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <SearchInput
              value={query}
              onChange={(next) => {
                setQuery(next);
                setPage(0);
              }}
              label={t("streams.emitter.sources.search")}
              size="sm"
              className="w-60"
            />
            <span className="text-sm text-fg-muted">
              {pinnedCount > 0 && t("streams.emitter.sources.pinnedCount", { count: pinnedCount })}
            </span>
            <Button
              variant="secondary"
              size="sm"
              className="ml-auto"
              onClick={() => onChange({ seed: emitter.seed + 1 })}
            >
              <IconRefresh className="size-4" aria-hidden />
              {t("streams.emitter.generateOthers")}
            </Button>
          </div>

          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t("streams.emitter.sources.source")}</TableHeaderCell>
                {columns.map((column) => (
                  <TableHeaderCell key={column.name} className="font-mono">
                    {column.label}
                  </TableHeaderCell>
                ))}
              </tr>
            </TableHead>
            <tbody>
              {rows.map((row) => {
                const pinned = emitter.pinned[String(row.number)] ?? {};
                return (
                  <TableRow key={row.number}>
                    <TableCell className="py-1.5 font-mono text-sm whitespace-nowrap">
                      {row.id}
                    </TableCell>
                    {columns.map((column) => (
                      <TableCell key={column.name} className="min-w-36 px-2 py-1.5">
                        <SourceCell
                          value={row.values[column.name]}
                          column={column}
                          pinned={column.name in pinned}
                          label={t("streams.emitter.sources.edit", {
                            name: column.name,
                            source: row.id,
                          })}
                          unpinLabel={t("streams.emitter.sources.unpin", {
                            name: column.name,
                            source: row.id,
                          })}
                          onPin={(value) =>
                            onChange({
                              pinned: pinValue(emitter.pinned, row.number, column.name, value),
                            })
                          }
                          onUnpin={() =>
                            onChange({
                              pinned: unpinValue(emitter.pinned, row.number, column.name),
                            })
                          }
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </tbody>
          </Table>
          {rows.length === 0 && !sources.isPending && (
            <p className="py-6 text-center text-sm text-fg-subtle">
              {t("streams.emitter.sources.noResults")}
            </p>
          )}

          <Pagination
            page={page}
            size={size}
            total={total}
            onPageChange={setPage}
            onSizeChange={(next) => {
              setSize(next);
              setPage(0);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
