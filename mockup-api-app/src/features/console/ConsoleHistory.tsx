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

/** The requests sent from the console, two lines each, by day; the loaded one is marked. */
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
        <div className="scrollbar-none flex min-h-0 flex-col gap-5 overflow-y-auto mask-[linear-gradient(#000,#000_calc(100%-32px),transparent)] pb-6">
          {byDay(entries).map(([day, items]) => (
            <section key={day}>
              <h3 className="px-2 pb-2 text-[11px] font-medium tracking-wide text-fg-subtle uppercase">
                {dayLabel(day)}
              </h3>
              <ul className="divide-y divide-line border-y border-line">
                {items.map((entry) => {
                  const active = entry.id === current;
                  const when = relativeTime(new Date(entry.at).toISOString(), i18n.language);
                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => onPick(entry)}
                        aria-current={active ? "true" : undefined}
                        className={cn(
                          "flex w-full flex-col gap-1 rounded-lg px-2 text-left transition-colors",
                          // Opaque and a pixel taller, so it covers the separators around it.
                          active
                            ? "relative z-10 -my-px bg-subtle py-[calc(0.625rem+1px)]"
                            : "py-2.5 hover:bg-subtle/50",
                        )}
                      >
                        <span className="flex w-full items-center gap-2">
                          <span
                            className={cn(
                              "shrink-0 font-mono text-xs font-semibold",
                              METHOD_TEXT[entry.request.method],
                            )}
                          >
                            {entry.request.method}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-fg">
                            {urlText(entry.request)}
                          </span>
                        </span>
                        <span className="flex w-full items-center gap-3 text-xs text-fg-subtle tabular-nums">
                          <span>{when}</span>
                          {entry.durationMs !== null && <span>{entry.durationMs} ms</span>}
                          <span
                            className={cn(
                              "ml-auto inline-flex items-center gap-1.5 font-mono font-semibold",
                              statusColor(entry.status),
                            )}
                          >
                            <span aria-hidden className="size-1.5 rounded-full bg-current" />
                            {entry.status ?? t("console.noStatus")}
                          </span>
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
