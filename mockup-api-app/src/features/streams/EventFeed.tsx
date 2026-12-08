import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { IconPause, IconPlay } from "@/components/icons";
import { cn } from "@/lib/cn";

import type { StreamSummary } from "./api";
import { prefersLessMotion } from "./stream-live";
import { LiveBars } from "./StreamParts";

const FEED_LENGTH = 24;
/** The feed never shows more than one event in this time, however fast the streams send. */
const FASTEST_TICK_MS = 650;

interface FeedEvent {
  key: number;
  time: string;
  path: string;
  body: Record<string, unknown>;
}

/** A stream picked at random, the busier ones more often. */
function pickByRate(streams: StreamSummary[]) {
  const total = streams.reduce((sum, stream) => sum + Math.sqrt(stream.eventsPerMinute), 0);
  let roll = Math.random() * total;
  return streams.find((stream) => (roll -= Math.sqrt(stream.eventsPerMinute)) <= 0) ?? streams[0];
}

/** One event built from a stream's sample: its chart field moves and its entity changes. */
function eventOf(stream: StreamSummary, key: number): FeedEvent {
  const body = Object.fromEntries(
    Object.entries(stream.sample).map(([name, value]) => {
      if (name === stream.chartField && typeof value === "number") {
        const spread = Math.max(Math.abs(value) * 0.05, 1);
        return [name, Math.round((value + (Math.random() - 0.5) * 2 * spread) * 100) / 100];
      }
      // Ids such as "hum-07" point to one of the stream's entities.
      if (typeof value === "string" && /-\d+$/.test(value) && stream.entityCount > 1) {
        const entity = String(1 + Math.floor(Math.random() * stream.entityCount)).padStart(2, "0");
        return [name, value.replace(/\d+$/, entity)];
      }
      return [name, value];
    }),
  );
  return {
    key,
    time: new Date().toLocaleTimeString("es", { hour12: false }),
    path: stream.path,
    body,
  };
}

/**
 * The latest events of the given running streams, newest on top, as a dark terminal column. It
 * can be frozen to read an event, and clicking one shows its whole body. It holds still when
 * nothing runs or the user prefers less motion.
 */
export function EventFeed({
  streams,
  className,
}: {
  streams: StreamSummary[];
  className?: string;
}) {
  const { t } = useTranslation();
  const running = useMemo(() => streams.filter((stream) => stream.status === "RUNNING"), [streams]);
  const single = streams.length === 1;
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [frozen, setFrozen] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  // Keys keep counting across restarts of the timer, so no two events share one.
  const lastKey = useRef(0);
  const live = running.length > 0 && !frozen;

  // The timer restarts only when what it sends changes, not each time the parent draws again.
  const latest = useRef(running);
  useEffect(() => {
    latest.current = running;
  });
  const perMinute = running.reduce((sum, stream) => sum + stream.eventsPerMinute, 0);
  const sending = running.map((stream) => `${stream.id}:${stream.updatedAt}`).join(",");

  useEffect(() => {
    if (!live || !sending || prefersLessMotion()) return undefined;
    const timer = setInterval(
      () => {
        const stream = pickByRate(latest.current);
        if (!stream) return;
        lastKey.current += 1;
        const event = eventOf(stream, lastKey.current);
        setEvents((current) => [event, ...current].slice(0, FEED_LENGTH));
      },
      Math.max(60_000 / Math.max(perMinute, 1), FASTEST_TICK_MS),
    );
    return () => clearInterval(timer);
  }, [live, sending, perMinute]);

  return (
    <section
      data-theme="dark"
      aria-label={t("streams.feed.title")}
      className={cn(
        "flex min-h-96 flex-col overflow-hidden rounded-2xl bg-canvas text-fg shadow-card",
        className,
      )}
    >
      <header className="flex h-12 items-center justify-between gap-3 border-b border-line pr-2 pl-4">
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium tracking-[0.16em] text-fg-subtle uppercase">
          <LiveBars live={live} />
          {frozen ? t("streams.feed.frozen") : t("streams.feed.title")}
        </span>
        {running.length > 0 && (
          <button
            type="button"
            onClick={() => setFrozen((current) => !current)}
            aria-pressed={frozen}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
          >
            {frozen ? (
              <IconPlay className="size-3.5" aria-hidden />
            ) : (
              <IconPause className="size-3.5" aria-hidden />
            )}
            {frozen ? t("streams.feed.follow") : t("streams.feed.freeze")}
          </button>
        )}
      </header>
      <ol
        aria-live="off"
        className={cn(
          "flex flex-1 flex-col gap-1 px-2 py-2 font-mono text-[11px]",
          frozen
            ? "overflow-y-auto"
            : "overflow-hidden mask-[linear-gradient(#000_70%,transparent)]",
        )}
      >
        {events.length === 0 ? (
          <li className="px-2 py-1 text-fg-subtle">
            {running.length > 0
              ? t("streams.feed.waiting")
              : single
                ? t("streams.feed.paused")
                : t("streams.feed.empty")}
          </li>
        ) : (
          events.map((event) => {
            const expanded = open === event.key;
            return (
              <li key={event.key} className="animate-row-in">
                <button
                  type="button"
                  onClick={() => setOpen(expanded ? null : event.key)}
                  aria-expanded={expanded}
                  className={cn(
                    "flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-subtle",
                    expanded && "bg-subtle",
                  )}
                >
                  <span className="flex gap-2">
                    <span className="text-fg-subtle">{event.time}</span>
                    {!single && <span className="text-brand-text">{event.path}</span>}
                  </span>
                  {expanded ? (
                    <pre className="whitespace-pre-wrap text-fg">
                      {JSON.stringify(event.body, null, 2)}
                    </pre>
                  ) : (
                    <span className="truncate text-fg-muted">{JSON.stringify(event.body)}</span>
                  )}
                </button>
              </li>
            );
          })
        )}
      </ol>
    </section>
  );
}
