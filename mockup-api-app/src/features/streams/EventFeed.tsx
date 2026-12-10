import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { IconClose, IconCopy, IconPause, IconPlay, IconSearch } from "@/components/icons";
import { SearchInput } from "@/components/ui/SearchInput";
import { Select } from "@/components/ui/Select";
import { toast } from "@/components/ui/toast";
import { LiveBars } from "@/components/ui/LiveBars";
import { cn } from "@/lib/cn";

import type { StreamSummary } from "./api";
import { onSent } from "./stream-bus";
import { brief, clock, NUMBER } from "./stream-format";
import { prefersLessMotion } from "./stream-live";

/** Lines kept in the list, and events kept waiting to be shown. */
const LIST_LENGTH = 60;
const WAITING_LENGTH = 300;
/** Events are made in small batches, and shown one a second at most so they can be read. */
const MAKE_EVERY_MS = 500;
const SHOW_EVERY_MS = 1000;
const MAX_BATCH = 25;
/** Fields shown on a line, besides the entity. */
const LINE_FIELDS = 3;
const ALL = "__all__";
/** Share of events that are notices, sent when something happens, not with the rhythm. */
const OCCASIONAL_SHARE = 0.08;

/** Puts the cursor in the search box when it opens. */
const focusOnMount = (input: HTMLInputElement | null) => {
  input?.focus();
};

/** Whether an event holds the text searched, in a field's name or value. */
function matches(event: { body: Record<string, unknown> }, query: string) {
  return query === "" || JSON.stringify(event.body).toLowerCase().includes(query);
}

interface FeedEvent {
  seq: number;
  at: Date;
  entity: string | null;
  /** Its type's name; null when the stream has one kind of event. */
  type: string | null;
  body: Record<string, unknown>;
  /** Sent by hand, from the control panel. */
  manual?: boolean;
}

/** The field that names the entity, such as "sensorId": a text ending in a number like "hum-07". */
function entityFieldOf(stream: StreamSummary): string | null {
  if (stream.entityCount < 2) return null;
  const found = Object.entries(stream.sample).find(
    ([, value]) => typeof value === "string" && /-\d+$/.test(value),
  );
  return found ? found[0] : null;
}

/** The names of the stream's entities: "hum-01" to "hum-20". */
function entitiesOf(stream: StreamSummary, field: string | null): string[] {
  const sample = field ? stream.sample[field] : null;
  if (typeof sample !== "string") return [];
  const prefix = sample.replace(/\d+$/, "");
  return Array.from(
    { length: stream.entityCount },
    (_, index) => `${prefix}${String(index + 1).padStart(2, "0")}`,
  );
}

/**
 * What the next event is: now and then a notice, otherwise a regular event; null when the
 * stream has no notices and its events need no name.
 */
function typeOf(stream: StreamSummary): string | null {
  // Only a stream of its own fields sends notices; the others keep them for when they switch back.
  const notices = stream.source === "FIELDS" ? stream.notices : [];
  if (notices.length === 0) return null;
  if (Math.random() < OCCASIONAL_SHARE) {
    return notices[Math.floor(Math.random() * notices.length)]?.name ?? null;
  }
  return stream.eventName;
}

/** One event built from the stream's sample: its chart field moves and its entity changes. */
function eventOf(
  stream: StreamSummary,
  seq: number,
  entityField: string | null,
  entities: string[],
): FeedEvent {
  const entity = entities.length > 0 ? entities[Math.floor(Math.random() * entities.length)] : null;
  const type = typeOf(stream);
  const sample = (type && stream.noticeSamples[type]) || stream.sample;
  const body = Object.fromEntries(
    Object.entries(sample).map(([name, value]) => {
      if (name === stream.chartField && typeof value === "number") {
        const spread = Math.max(Math.abs(value) * 0.05, 1);
        return [name, Math.round((value + (Math.random() - 0.5) * 2 * spread) * 100) / 100];
      }
      if (name === entityField && entity) return [name, entity];
      return [name, value];
    }),
  );
  return { seq, at: new Date(), entity: entity ?? null, type, body };
}

/**
 * The events a stream sends, newest on top, as a dark terminal column. One new line a second at
 * most, so they can be read: the rest wait, counted, until asked for. It stops while the pointer
 * is over the list or when frozen, can follow one entity, and shows the event picked in full at
 * the bottom.
 */
export function EventFeed({ stream, className }: { stream: StreamSummary; className?: string }) {
  const { t } = useTranslation();
  const running = stream.status === "RUNNING";
  const entityField = entityFieldOf(stream);
  const entities = entitiesOf(stream, entityField);
  const [entity, setEntity] = useState(ALL);
  const [typeFilter, setTypeFilter] = useState(ALL);
  const types =
    stream.source === "FIELDS" && stream.notices.length > 0
      ? [stream.eventName, ...stream.notices.map((notice) => notice.name)]
      : [];
  const compact = types.length > 0 && entities.length > 0;
  const [list, setList] = useState<FeedEvent[]>([]);
  const [waiting, setWaiting] = useState(0);
  const [frozen, setFrozen] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [picked, setPicked] = useState<FeedEvent | null>(null);
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  // Events not shown yet, newest first; the count goes on past the ones kept.
  const queue = useRef<FeedEvent[]>([]);
  const lastSeq = useRef(0);
  const owed = useRef(0);
  const stopped = frozen || hovering;
  const following = entity === ALL ? entities : [entity];

  // The stream as last drawn, for the timer: it restarts only when the rate or entities change.
  const latest = useRef({ stream, entityField, total: entities.length, typeFilter, query });
  useEffect(() => {
    latest.current = { stream, entityField, total: entities.length, typeFilter, query };
  });

  // Makes events at the stream's rate while it runs, for the entities followed.
  const followingKey = following.join(",");
  const { totalPerMinute: eventsPerMinute } = stream;
  useEffect(() => {
    if (!running || prefersLessMotion()) return undefined;
    const followed = followingKey ? followingKey.split(",") : [];
    const timer = setInterval(() => {
      const {
        stream: source,
        entityField: field,
        total,
        typeFilter: only,
        query: text,
      } = latest.current;
      const share = total > 0 ? followed.length / total : 1;
      owed.current += ((eventsPerMinute * share) / 60_000) * MAKE_EVERY_MS;
      const count = Math.floor(owed.current);
      if (count === 0) return;
      owed.current -= count;
      // Events of other types are made and let go, so a type keeps its share of the rate.
      const made = Array.from({ length: Math.min(count, MAX_BATCH) }, () =>
        eventOf(source, 0, field, followed),
      )
        .filter((event) => (only === ALL || event.type === only) && matches(event, text))
        .map((event) => {
          lastSeq.current += 1;
          // Fresh events, made just above: numbering them in place copies nothing.
          return Object.assign(event, { seq: lastSeq.current });
        })
        .toReversed();
      if (made.length === 0) return;
      const kept = only === ALL && text === "" ? count : made.length;
      queue.current = [...made, ...queue.current].slice(0, WAITING_LENGTH);
      setWaiting((current) => current + kept);
    }, MAKE_EVERY_MS);
    return () => clearInterval(timer);
  }, [running, followingKey, eventsPerMinute]);

  // An event sent by hand shows on top at once, whatever is waiting.
  const { id: streamId, typeField } = stream;
  useEffect(
    () =>
      onSent(streamId, (body) => {
        lastSeq.current += 1;
        const sentEntity = entityField ? body[entityField] : undefined;
        const type = body[typeField];
        const sent: FeedEvent = {
          seq: lastSeq.current,
          at: new Date(),
          entity: typeof sentEntity === "string" ? sentEntity : null,
          type: typeof type === "string" ? type : null,
          body,
          manual: true,
        };
        setList((current) => [sent, ...current].slice(0, LIST_LENGTH));
      }),
    [streamId, typeField, entityField],
  );

  // Shows the newest waiting event once a second, unless stopped.
  useEffect(() => {
    if (stopped) return undefined;
    const timer = setInterval(() => {
      const [newest, ...rest] = queue.current;
      if (!newest) return;
      queue.current = rest;
      setList((current) => [newest, ...current].slice(0, LIST_LENGTH));
      setWaiting((current) => Math.max(0, current - 1));
    }, SHOW_EVERY_MS);
    return () => clearInterval(timer);
  }, [stopped]);

  /** Puts every waiting event in the list at once, in order. */
  const showAll = () => {
    const merged = [...queue.current, ...list].toSorted((a, b) => b.seq - a.seq);
    setList(merged.slice(0, LIST_LENGTH));
    queue.current = [];
    setWaiting(0);
  };

  const restart = () => {
    setList([]);
    queue.current = [];
    setWaiting(0);
    setPicked(null);
  };
  const pickEntity = (next: string) => {
    setEntity(next);
    restart();
  };
  const pickType = (next: string) => {
    setTypeFilter(next);
    restart();
  };

  const visible = query === "" ? list : list.filter((event) => matches(event, query));

  const lineFields = (event: FeedEvent) =>
    Object.entries(event.body)
      .filter(([name]) => name !== entityField && !(event.type && name === stream.typeField))
      // The charted field first: it is the one that moves.
      .toSorted(([a], [b]) => Number(b === stream.chartField) - Number(a === stream.chartField))
      .slice(0, LINE_FIELDS);

  return (
    <section
      data-theme="dark"
      aria-label={t("streams.feed.title")}
      className={cn(
        "flex min-h-96 flex-col overflow-hidden rounded-2xl bg-canvas text-fg shadow-card",
        className,
      )}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line pr-2 pl-4">
        <span className="mr-auto inline-flex items-center gap-2 text-sm font-semibold text-fg">
          <LiveBars live={running && !stopped} />
          {frozen ? t("streams.feed.frozen") : t("streams.feed.title")}
        </span>
        {types.length > 0 && (
          <Select
            value={typeFilter}
            onValueChange={pickType}
            aria-label={t("streams.feed.type")}
            size="sm"
            variant="ghost"
            options={[
              { value: ALL, label: t("streams.feed.allTypes") },
              ...types.map((name) => ({ value: name, label: name })),
            ]}
          />
        )}
        {entities.length > 0 && (
          <Select
            value={entity}
            onValueChange={pickEntity}
            aria-label={t("streams.feed.entity")}
            size="sm"
            variant="ghost"
            options={[
              { value: ALL, label: t("streams.feed.allEntities") },
              ...entities.map((name) => ({ value: name, label: name })),
            ]}
          />
        )}
        <button
          type="button"
          onClick={() => {
            if (searching) setSearch("");
            setSearching(!searching);
          }}
          aria-pressed={searching}
          aria-label={t("streams.feed.search")}
          title={t("streams.feed.search")}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
            searching && "bg-subtle text-fg",
          )}
        >
          <IconSearch className="size-4" aria-hidden />
        </button>
        {running && (
          <button
            type="button"
            onClick={() => setFrozen((current) => !current)}
            aria-pressed={frozen}
            // With two filters there is room only for its icon.
            aria-label={
              compact ? (frozen ? t("streams.feed.follow") : t("streams.feed.freeze")) : undefined
            }
            title={
              compact ? (frozen ? t("streams.feed.follow") : t("streams.feed.freeze")) : undefined
            }
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg",
              compact ? "w-8 justify-center" : "px-2.5",
            )}
          >
            {frozen ? (
              <IconPlay className="size-3.5" aria-hidden />
            ) : (
              <IconPause className="size-3.5" aria-hidden />
            )}
            {!compact && (frozen ? t("streams.feed.follow") : t("streams.feed.freeze"))}
          </button>
        )}
      </header>

      {searching && (
        <div className="shrink-0 border-b border-line p-2">
          <SearchInput
            ref={focusOnMount}
            value={search}
            onChange={setSearch}
            label={t("streams.feed.search")}
            size="sm"
          />
        </div>
      )}

      {waiting > 0 && (
        <button
          type="button"
          onClick={showAll}
          className="flex h-9 shrink-0 items-center justify-between border-b border-line px-4 text-xs text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
        >
          <span className="tabular-nums">
            {t("streams.feed.newEvents", { count: waiting, value: NUMBER.format(waiting) })}
          </span>
          <span className="font-medium text-brand-text">{t("streams.feed.showAll")}</span>
        </button>
      )}

      {/* The list stops while the pointer is over it, so a line can be read and clicked. */}
      <div
        className="flex min-h-0 flex-1 flex-col"
        onMouseEnter={() => setHovering(true)}
        onMouseLeave={() => setHovering(false)}
      >
        <ol
          aria-live="off"
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-2 font-mono text-[11px]"
        >
          {visible.length === 0 ? (
            <li className="px-2 py-1 text-fg-subtle">
              {list.length > 0
                ? t("streams.feed.noMatches")
                : running
                  ? t("streams.feed.waiting")
                  : t("streams.feed.paused")}
            </li>
          ) : (
            visible.map((event) => (
              <li key={event.seq} className="animate-row-in">
                <button
                  type="button"
                  onClick={() => setPicked(picked?.seq === event.seq ? null : event)}
                  aria-pressed={picked?.seq === event.seq}
                  className={cn(
                    "flex w-full items-baseline gap-3 rounded-md px-2 py-1 text-left whitespace-nowrap transition-colors hover:bg-subtle",
                    picked?.seq === event.seq && "bg-subtle",
                  )}
                >
                  <span className="shrink-0 text-fg-subtle tabular-nums">{clock(event.at)}</span>
                  {event.entity && <span className="shrink-0 text-brand-text">{event.entity}</span>}
                  {event.type && (
                    <span className="shrink-0 font-semibold text-fg">{event.type}</span>
                  )}
                  {event.manual && (
                    <span className="shrink-0 rounded bg-brand-soft px-1 text-[10px] font-medium text-brand-soft-fg">
                      {t("streams.feed.manual")}
                    </span>
                  )}
                  <span className="flex min-w-0 gap-3 overflow-hidden text-fg-muted">
                    {lineFields(event).map(([name, value]) => (
                      <span key={name} className="shrink-0">
                        <span className="text-fg-subtle">{name}</span>{" "}
                        <span className="text-fg">{brief(value)}</span>
                      </span>
                    ))}
                  </span>
                </button>
              </li>
            ))
          )}
        </ol>
      </div>

      {picked && (
        <div className="flex max-h-[45%] shrink-0 flex-col border-t border-line">
          <div className="flex h-10 shrink-0 items-center gap-3 pr-2 pl-4 font-mono text-[11px]">
            {picked.entity && <span className="text-brand-text">{picked.entity}</span>}
            {picked.type && <span className="font-semibold text-fg">{picked.type}</span>}
            <span className="text-fg-subtle tabular-nums">{clock(picked.at, true)}</span>
            <span className="mr-auto text-fg-subtle tabular-nums">
              {t("streams.feed.seq", { value: picked.seq })}
            </span>
            <button
              type="button"
              onClick={() =>
                void navigator.clipboard
                  .writeText(JSON.stringify(picked.body, null, 2))
                  .then(() => toast.success(t("console.copied")))
              }
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconCopy className="size-3.5" aria-hidden />
              {t("streams.feed.copy")}
            </button>
            <button
              type="button"
              onClick={() => setPicked(null)}
              aria-label={t("streams.feed.closeEvent")}
              className="grid size-7 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-subtle hover:text-fg"
            >
              <IconClose className="size-3.5" aria-hidden />
            </button>
          </div>
          <pre className="min-h-0 flex-1 overflow-auto px-4 pb-4 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-fg">
            {JSON.stringify(picked.body, null, 2)}
          </pre>
        </div>
      )}
    </section>
  );
}
