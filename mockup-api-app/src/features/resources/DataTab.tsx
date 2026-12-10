import { useDeferredValue, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import {
  IconChevronLeft,
  IconChevronRight,
  IconCode,
  IconDelete,
  IconMore,
  IconPlus,
  IconRefresh,
  IconViewList,
  IllustrationDatabase,
  IllustrationSearch,
} from "@/components/icons";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/Dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/DropdownMenu";
import { EmptyState } from "@/components/ui/EmptyState";
import { Pagination } from "@/components/ui/Pagination";
import { SearchInput } from "@/components/ui/SearchInput";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { toast } from "@/components/ui/toast";
import { CodeEditor } from "@/features/endpoints/editor/CodeEditor";
import { ApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { useUndoToast } from "@/features/snapshots/use-undo";
import { isRecord } from "@/lib/values";

import {
  useAllRecords,
  useCreateRecord,
  useDeleteRecords,
  useRecord,
  useRecords,
  useRegenerateRecords,
  useReplaceRecords,
  type ResourceDetail,
  type ResourceRecord,
  type ResourceSummary,
} from "./api";
import { INPUT_CLASS } from "./field-rules";
import { Cell } from "./DataCells";
import { ColumnPicker } from "./ColumnPicker";
import { RecordPanel } from "./RecordPanel";

type View = "table" | "json";

/** Most records regenerating can make, as the server allows. */
const MAX_RECORDS = 1000;

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? (error.detail ?? fallback) : fallback;

/** Downloads a list of records as a JSON file. */
interface Edges {
  /** Whether columns went under the fixed ones on the left. */
  left: boolean;
  /** Data columns in full view, counted from 1, and how many there are. */
  from: number;
  to: number;
  total: number;
}

const NO_EDGES: Edges = { left: false, from: 0, to: 0, total: 0 };
const sameEdges = (a: Edges, b: Edges) =>
  a.left === b.left && a.from === b.from && a.to === b.to && a.total === b.total;

/** Which data columns a scrolling table shows in full, past the fixed ones on the left. */
function measureEdges(box: HTMLElement, set: (update: (current: Edges) => Edges) => void) {
  // The first header holds the checkboxes; the second, the id, stays fixed beside it.
  const headers = [...box.querySelectorAll<HTMLElement>("thead th")].slice(1);
  // Measured on screen: a fixed column reports where it sticks, not where it sits in the table.
  const fixed = headers[0]?.getBoundingClientRect();
  const area = box.getBoundingClientRect();
  const start = fixed ? fixed.right : area.left;
  const end = area.left + box.clientWidth;
  const shown = headers
    .map((header, index) => ({ index, rect: header.getBoundingClientRect() }))
    .filter(({ index, rect }) => index === 0 || (rect.left >= start - 1 && rect.right <= end + 1));
  const next: Edges = {
    left: box.scrollLeft > 0,
    // Before scrolling, the count starts at the id; after, at the first column past it.
    from: box.scrollLeft > 0 ? (shown[1]?.index ?? 0) + 1 : 1,
    to: (shown.at(-1)?.index ?? 0) + 1,
    total: headers.length,
  };
  set((current) => (sameEdges(current, next) ? current : next));
}

/** The columns hidden in a resource's table, kept in the browser between visits. */
function useHiddenColumns(resourceId: string) {
  const key = `mockupapi:hidden-columns:${resourceId}`;
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      return new Set(Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : []);
    } catch {
      return new Set();
    }
  });
  const save = (next: ReadonlySet<string>) => {
    setHidden(next);
    localStorage.setItem(key, JSON.stringify([...next]));
  };
  const toggle = (column: string) => {
    const next = new Set(hidden);
    if (!next.delete(column)) next.add(column);
    save(next);
  };
  return { hidden, toggle, showAll: () => save(new Set()) };
}

/** The id column stays on the left, beside the checkboxes, while the rest scrolls. */
const STICKY_ID = "sticky left-10 z-10";
/** A shadow on the id column once columns have scrolled under it. */
const STICKY_SHADOW = "shadow-[6px_0_8px_-6px_rgb(0_0_0/0.18)]";

function download(records: ResourceRecord[], name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(records, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** Every record as JSON, editable; changes apply all at once. */
function JsonView({ projectId, resource }: { projectId: string; resource: ResourceDetail }) {
  const { t } = useTranslation();
  const all = useAllRecords(projectId, resource.id);
  const replace = useReplaceRecords(projectId, resource.id);
  const undo = useUndoToast(projectId);
  const saved = all.data ? JSON.stringify(all.data, null, 2) : "";
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? saved;
  const dirty = text !== null && text !== saved;
  let parsed: unknown;
  try {
    parsed = JSON.parse(shown);
  } catch {
    parsed = undefined;
  }
  const records = Array.isArray(parsed) && parsed.every(isRecord) ? parsed : null;
  const valid = records !== null;

  if (all.isPending) return <Skeleton className="h-96 w-full rounded-2xl" />;
  return (
    <div className="flex flex-col gap-3">
      {replace.error && (
        <Alert tone="danger">{errorText(replace.error, t("errors.unexpected"))}</Alert>
      )}
      <div className="overflow-hidden rounded-2xl bg-surface shadow-card">
        <div className="flex h-11 items-center justify-between gap-3 border-b border-line bg-canvas px-4 text-sm">
          <span className={cn(valid ? "text-fg-muted" : "text-danger")}>
            {valid
              ? t("resources.data.jsonCount", { count: records.length })
              : t("resources.data.jsonInvalid")}
          </span>
          <span className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={!dirty || replace.isPending}
              onClick={() => setText(null)}
            >
              {t("editor.discard")}
            </Button>
            <Button
              size="sm"
              disabled={!dirty || !valid || replace.isPending}
              onClick={() =>
                replace.mutate(records ?? [], {
                  onSuccess: ({ snapshotId }) => {
                    setText(null);
                    undo(t("resources.data.replaced"), undefined, snapshotId);
                  },
                })
              }
            >
              {replace.isPending ? t("editor.saving") : t("resources.data.saveJson")}
            </Button>
          </span>
        </div>
        <CodeEditor
          value={shown}
          onChange={setText}
          language="json"
          errorMessage={t("resources.data.jsonInvalid")}
          variables={[]}
          label={t("resources.data.jsonLabel")}
          invalid={!valid}
        />
      </div>
    </div>
  );
}

/**
 * A resource's records: a table with search, pages, selection and a panel to edit each one, or
 * all of them as JSON. Records can be added, regenerated from the fields, imported and exported.
 */
export function DataTab({
  projectId,
  resource,
  siblings,
}: {
  projectId: string;
  resource: ResourceDetail;
  siblings: ResourceSummary[];
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<View>("table");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim());
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<ResourceRecord | null>(null);
  // A record linked from another resource (?record=…) opens in the panel once it loads.
  const [params, setParams] = useSearchParams();
  const linkedId = params.get("record");
  const linked = useRecord(projectId, resource.id, linkedId ?? "", linkedId !== null).data;
  const shownRecord = open ?? (linkedId !== null ? (linked ?? null) : null);
  const closeRecord = () => {
    setOpen(null);
    if (linkedId !== null) {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete("record");
          return next;
        },
        { replace: true },
      );
    }
  };
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [count, setCount] = useState(String(resource.recordCount || 20));
  const [importing, setImporting] = useState<ResourceRecord[] | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const records = useRecords(projectId, resource.id, { page, size, q });
  const all = useAllRecords(projectId, resource.id, false);
  const create = useCreateRecord(projectId, resource.id);
  const remove = useDeleteRecords(projectId, resource.id);
  const regenerate = useRegenerateRecords(projectId, resource.id);
  const replace = useReplaceRecords(projectId, resource.id);
  const undo = useUndoToast(projectId);

  const idField = resource.idField;
  const hiddenColumns = useHiddenColumns(resource.id);
  const scroller = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState<Edges>(NO_EDGES);
  // Measured on scroll, and whenever the box or the table inside it changes size.
  const observeEdges = (box: HTMLDivElement | null) => {
    if (!box) return undefined;
    const observer = new ResizeObserver(() => measureEdges(box, setEdges));
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  };
  const keyOf = (record: ResourceRecord) => String(record[idField]);
  const rows = records.data?.content ?? [];
  const total = records.data?.totalElements ?? 0;
  const pageKeys = rows.map(keyOf);
  const allOnPage = pageKeys.length > 0 && pageKeys.every((key) => selected.has(key));
  const fileName = `${resource.basePath.slice(1).replaceAll("/", "-") || "records"}.json`;

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const addRecord = () =>
    create.mutate(
      {},
      {
        onSuccess: (record) => {
          setPage(0);
          setOpen(record);
          toast.success(t("resources.data.created"));
        },
        onError: (error) => toast.error(errorText(error, t("errors.unexpected"))),
      },
    );

  const exportAll = async () => {
    const result = await all.refetch();
    if (result.data) download(result.data, fileName);
    else toast.error(t("errors.unexpected"));
  };

  const readFile = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const list: unknown[] = Array.isArray(parsed) ? parsed : [parsed];
      const imported = list.filter(isRecord);
      if (imported.length !== list.length) throw new Error("shape");
      setImporting(imported);
    } catch {
      toast.error(t("resources.data.importInvalid"));
    }
  };

  // The id goes first: it stays in place while the other columns scroll.
  const allColumns: string[] = [
    idField,
    ...resource.fields.map((field) => field.name).filter((name) => name !== idField),
    ...new Set(
      rows.flatMap((record) =>
        Object.keys(record).filter((key) => !resource.fields.some((field) => field.name === key)),
      ),
    ),
  ];
  const columns = allColumns.filter((column) => !hiddenColumns.hidden.has(column));

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl
          legend={t("resources.data.views.label")}
          name="data-view"
          value={view}
          onChange={setView}
          options={[
            { value: "table", label: t("resources.data.views.table"), icon: IconViewList },
            { value: "json", label: t("resources.data.views.json"), icon: IconCode },
          ]}
        />
        {view === "table" && (
          <SearchInput
            value={query}
            onChange={(next) => {
              setQuery(next);
              setPage(0);
            }}
            label={t("resources.data.search")}
            size="sm"
            className="w-64"
          />
        )}
        {view === "table" && total > 0 && (
          <ColumnPicker
            columns={allColumns}
            fixed={idField}
            hidden={hiddenColumns.hidden}
            onToggle={hiddenColumns.toggle}
            onShowAll={hiddenColumns.showAll}
          />
        )}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={addRecord}
          disabled={create.isPending}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong disabled:opacity-60"
        >
          <IconPlus className="size-4" aria-hidden />
          {t("resources.data.add")}
        </button>
        <button
          type="button"
          onClick={() => setRegenerating(true)}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3.5 text-sm font-medium text-fg transition-colors hover:border-line-strong"
        >
          <IconRefresh className="size-4" aria-hidden />
          {t("resources.data.regenerate")}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("resources.data.more")}
            className="grid size-10 place-items-center rounded-xl text-fg-muted transition-colors hover:bg-subtle hover:text-fg data-[state=open]:bg-subtle"
          >
            <IconMore className="size-5" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
              {t("resources.data.import")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void exportAll()}>
              {t("resources.data.export")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void readFile(file);
          }}
        />
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {toolbar}

      {view === "json" ? (
        <JsonView projectId={projectId} resource={resource} />
      ) : records.isPending ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : records.isError ? (
        <Alert tone="danger">
          <span className="flex flex-wrap items-center justify-between gap-3">
            {t("resources.data.loadError")}
            <Button variant="secondary" size="sm" onClick={() => void records.refetch()}>
              {t("common.retry")}
            </Button>
          </span>
        </Alert>
      ) : total === 0 ? (
        q ? (
          <EmptyState icon={IllustrationSearch} title={t("resources.data.noResults")} />
        ) : (
          <EmptyState
            icon={IllustrationDatabase}
            title={t("resources.data.empty.title")}
            description={t("resources.data.empty.description")}
          />
        )
      ) : (
        <>
          {selected.size > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-subtle px-4 py-2 text-sm">
              <span className="font-medium tabular-nums">
                {t("resources.data.selected", { count: selected.size })}
              </span>
              <span className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
                  {t("resources.data.clearSelection")}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  className="gap-2"
                  onClick={() => setConfirmDelete([...selected])}
                >
                  <IconDelete className="size-4" aria-hidden />
                  {t("resources.data.deleteSelected")}
                </Button>
              </span>
            </div>
          )}

          {edges.total > 0 && (edges.left || edges.to < edges.total) && (
            <div className="-mb-2 flex items-center justify-end gap-1.5 text-xs text-fg-muted">
              <span className="mr-1 tabular-nums">
                {t("resources.data.columns", {
                  from: edges.from,
                  to: edges.to,
                  total: edges.total,
                })}
              </span>
              {(["left", "right"] as const).map((side) => {
                const Chevron = side === "left" ? IconChevronLeft : IconChevronRight;
                const disabled = side === "left" ? !edges.left : edges.to >= edges.total;
                return (
                  <button
                    key={side}
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      scroller.current?.scrollBy({
                        left: side === "left" ? -320 : 320,
                        behavior: "smooth",
                      })
                    }
                    aria-label={t(`resources.data.scrollColumns.${side}`)}
                    className="grid size-7 place-items-center rounded-lg border border-line bg-surface text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Chevron className="size-4" aria-hidden />
                  </button>
                );
              })}
            </div>
          )}

          <div className="relative overflow-hidden rounded-2xl bg-surface shadow-card">
            <div
              ref={(box) => {
                scroller.current = box;
                return observeEdges(box);
              }}
              onScroll={(event) => measureEdges(event.currentTarget, setEdges)}
              className="max-h-[max(24rem,calc(100dvh-24rem))] overflow-auto"
            >
              <table className="w-full border-separate border-spacing-0 text-sm">
                <thead className="sticky top-0 z-20 bg-surface">
                  <tr>
                    <th
                      scope="col"
                      className="sticky left-0 z-10 w-10 min-w-10 border-b border-line bg-surface py-2.5 pl-4"
                    >
                      <input
                        type="checkbox"
                        checked={allOnPage}
                        onChange={() =>
                          setSelected((current) => {
                            const next = new Set(current);
                            for (const key of pageKeys) {
                              if (allOnPage) next.delete(key);
                              else next.add(key);
                            }
                            return next;
                          })
                        }
                        aria-label={t("resources.data.selectPage")}
                        className="size-4 accent-brand"
                      />
                    </th>
                    {columns.map((column) => (
                      <th
                        key={column}
                        scope="col"
                        className={cn(
                          "border-b border-line bg-surface px-4 py-2.5 text-left font-mono text-xs font-medium whitespace-nowrap text-fg-subtle",
                          column === idField && STICKY_ID,
                          column === idField && edges.left && STICKY_SHADOW,
                        )}
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((record) => {
                    const key = keyOf(record);
                    return (
                      <tr
                        key={key}
                        onClick={() => setOpen(record)}
                        className={cn(
                          "group cursor-pointer [&>td]:border-b [&>td]:border-line [&>td]:transition-colors last:[&>td]:border-0",
                          selected.has(key)
                            ? "[&>td]:bg-[color-mix(in_oklab,var(--color-brand-soft)_30%,var(--color-surface))]"
                            : "[&>td]:bg-surface hover:[&>td]:bg-subtle",
                        )}
                      >
                        <td className="sticky left-0 z-10 w-10 min-w-10 py-3 pl-4">
                          <input
                            type="checkbox"
                            checked={selected.has(key)}
                            onChange={() => toggle(key)}
                            onClick={(event) => event.stopPropagation()}
                            aria-label={t("resources.data.select", { id: key })}
                            className="size-4 accent-brand"
                          />
                        </td>
                        {columns.map((column) => {
                          const field = resource.fields.find(
                            (candidate) => candidate.name === column,
                          );
                          return (
                            <td
                              key={column}
                              className={cn(
                                "px-4 py-3 align-middle whitespace-nowrap",
                                column === idField && STICKY_ID,
                                column === idField && edges.left && STICKY_SHADOW,
                              )}
                            >
                              {column === idField ? (
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setOpen(record);
                                  }}
                                  aria-label={t("resources.data.open", { id: key })}
                                  className="rounded-md text-left outline-none focus-visible:outline-2 focus-visible:outline-brand"
                                >
                                  <Cell
                                    value={record[column]}
                                    field={field}
                                    column={column}
                                    projectId={projectId}
                                    siblings={siblings}
                                  />
                                </button>
                              ) : (
                                <Cell
                                  value={record[column]}
                                  field={field}
                                  column={column}
                                  projectId={projectId}
                                  siblings={siblings}
                                />
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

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
        </>
      )}

      <RecordPanel
        projectId={projectId}
        resourceId={resource.id}
        idField={idField}
        fields={resource.fields}
        siblings={siblings}
        record={shownRecord}
        onClose={closeRecord}
        onDelete={(record) => setConfirmDelete([keyOf(record)])}
      />

      <Dialog
        open={confirmDelete !== null}
        onOpenChange={(next) => {
          if (!next) setConfirmDelete(null);
        }}
      >
        <DialogContent
          title={t("resources.data.deleteTitle", { count: confirmDelete?.length ?? 0 })}
          description={t("resources.data.deleteDescription")}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() => {
                  const ids = confirmDelete ?? [];
                  const typed = ids.map((id) => {
                    const value = rows.find((record) => keyOf(record) === id)?.[idField];
                    return typeof value === "string" || typeof value === "number" ? value : id;
                  });
                  remove.mutate(typed, {
                    onSuccess: ({ snapshotId }) => {
                      setSelected((current) => {
                        const next = new Set(current);
                        for (const id of ids) next.delete(id);
                        return next;
                      });
                      setConfirmDelete(null);
                      closeRecord();
                      undo(
                        t("resources.data.deleted", { count: ids.length }),
                        undefined,
                        snapshotId,
                      );
                    },
                    onError: (error) => toast.error(errorText(error, t("errors.unexpected"))),
                  });
                }}
              >
                {t("resources.data.deleteConfirm")}
              </Button>
            </>
          }
        />
      </Dialog>

      <Dialog open={regenerating} onOpenChange={setRegenerating}>
        <DialogContent
          title={t("resources.data.regenerateTitle")}
          description={t("resources.data.regenerateDescription", { count: resource.recordCount })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                disabled={
                  regenerate.isPending || !/^\d+$/.test(count) || Number(count) > MAX_RECORDS
                }
                onClick={() =>
                  regenerate.mutate(Number(count), {
                    onSuccess: ({ snapshotId }) => {
                      setRegenerating(false);
                      setSelected(new Set());
                      setPage(0);
                      undo(
                        t("resources.data.regenerated", { count: Number(count) }),
                        undefined,
                        snapshotId,
                      );
                    },
                    onError: (error) => toast.error(errorText(error, t("errors.unexpected"))),
                  })
                }
              >
                {t("resources.data.regenerate")}
              </Button>
            </>
          }
        >
          <label className="flex flex-col gap-1.5 text-sm">
            {t("resources.data.count")}
            <input
              type="number"
              min={0}
              max={MAX_RECORDS}
              value={count}
              onChange={(event) => setCount(event.target.value)}
              aria-invalid={!/^\d+$/.test(count) || Number(count) > MAX_RECORDS}
              className={cn(INPUT_CLASS, "h-10 w-40 font-mono tabular-nums")}
            />
          </label>
        </DialogContent>
      </Dialog>

      <Dialog
        open={importing !== null}
        onOpenChange={(next) => {
          if (!next) setImporting(null);
        }}
      >
        <DialogContent
          title={t("resources.data.importTitle")}
          description={t("resources.data.importDescription", {
            current: resource.recordCount,
            count: importing?.length ?? 0,
          })}
          footer={
            <>
              <DialogClose asChild>
                <Button variant="secondary">{t("common.cancel")}</Button>
              </DialogClose>
              <Button
                disabled={replace.isPending}
                onClick={() =>
                  replace.mutate(importing ?? [], {
                    onSuccess: ({ snapshotId }) => {
                      setImporting(null);
                      setSelected(new Set());
                      setPage(0);
                      undo(t("resources.data.replaced"), undefined, snapshotId);
                    },
                    onError: (error) => toast.error(errorText(error, t("errors.unexpected"))),
                  })
                }
              >
                {t("resources.data.importConfirm")}
              </Button>
            </>
          }
        />
      </Dialog>
    </div>
  );
}
