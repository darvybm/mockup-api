import { useState } from "react";
import { useTranslation } from "react-i18next";

import { METHOD_TEXT } from "@/features/endpoints/endpoint-styles";
import { cn } from "@/lib/cn";
import { relativeTime } from "@/lib/relative-time";

import { urlText, type HistoryEntry } from "./console-request";

const statusColor = (status: number | null) =>
  status === null || status >= 500
    ? "text-danger"
    : status >= 400
      ? "text-warning"
      : "text-success";

const DAY_MS = 86_400_000;
const startOfDay = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** The entries by day, newest first, as they are stored. */
function byDay(entries: HistoryEntry[]) {
  const days = new Map<number, HistoryEntry[]>();
  for (const entry of entries) {
    const day = startOfDay(entry.at);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days];
}

/** The requests sent from the console, one line each by day; the loaded one is marked. */
export function ConsoleHistory({
  entries,
  current,
  onPick,
  onClear,
}: {
  entries: HistoryEntry[];
  current: string | null;
  onPick: (entry: HistoryEntry) => void;
  onClear: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [today] = useState(() => startOfDay(Date.now()));
  const dayLabel = (day: number) =>
    day === today
      ? t("console.today")
      : day === today - DAY_MS
        ? t("console.yesterday")
        : new Date(day).toLocaleDateString(i18n.language, { day: "numeric", month: "short" });

  return (
    <aside className="flex min-h-0 flex-col gap-2 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6.5rem)]">
      <div className="flex h-8 items-center justify-between px-2">
        <h2 className="text-sm font-semibold">{t("console.history")}</h2>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs text-fg-subtle transition-colors hover:text-danger"
          >
            {t("console.clearHistory")}
          </button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="px-2 text-sm text-fg-subtle">{t("console.noHistory")}</p>
      ) : (
        <div className="-mr-1 flex min-h-0 flex-col gap-3 overflow-y-auto pr-1">
          {byDay(entries).map(([day, items]) => (
            <section key={day}>
              <h3 className="px-2 pb-1 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                {dayLabel(day)}
              </h3>
              <ul>
                {items.map((entry) => {
                  const active = entry.id === current;
                  const when = relativeTime(new Date(entry.at).toISOString(), i18n.language);
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => onPick(entry)}
                        aria-current={active ? "true" : undefined}
                        title={entry.durationMs === null ? when : `${entry.durationMs} ms, ${when}`}
                        className={cn(
                          "relative flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left font-mono text-[13px] transition-colors",
                          active ? "bg-subtle" : "hover:bg-subtle/60",
                        )}
                      >
                        {active && (
                          <span
                            aria-hidden
                            className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-brand"
                          />
                        )}
                        <span
                          className={cn(
                            "w-12 shrink-0 text-xs font-semibold",
                            METHOD_TEXT[entry.request.method],
                          )}
                        >
                          {entry.request.method}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{urlText(entry.request)}</span>
                        <span
                          className={cn(
                            "shrink-0 text-xs font-semibold tabular-nums",
                            statusColor(entry.status),
                          )}
                        >
                          {entry.status ?? t("console.noStatus")}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
