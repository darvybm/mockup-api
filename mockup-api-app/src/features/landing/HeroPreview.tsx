import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Logo } from "@/components/brand/Logo";
import {
  IconSelector,
  NavConsole,
  NavDocs,
  NavEndpoints,
  NavInspector,
  NavOverview,
  NavResources,
  NavSnapshots,
} from "@/components/icons";
import { cn } from "@/lib/cn";
import { useReducedMotion } from "@/lib/use-reduced-motion";

import { RollingValue } from "./RollingValue";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

interface Book {
  id: number;
  title: string;
  price: string;
  author: number;
  published: string;
}

interface RequestEvent {
  method: Method;
  path: string;
  status: number;
  ms: number;
}

const BOOKS: Book[] = [
  { id: 41, title: "La sombra del viento", price: "21.90", author: 3, published: "2001-04-17" },
  { id: 42, title: "El nombre del viento", price: "18.50", author: 7, published: "2007-03-27" },
  { id: 43, title: "Cien años de soledad", price: "15.00", author: 1, published: "1967-05-30" },
  { id: 44, title: "Rayuela", price: "12.75", author: 9, published: "1963-06-28" },
  { id: 45, title: "Ficciones", price: "9.90", author: 4, published: "1944-01-01" },
  { id: 46, title: "Pedro Páramo", price: "11.40", author: 2, published: "1955-03-19" },
  { id: 47, title: "La casa de los espíritus", price: "16.20", author: 5, published: "1982-01-01" },
];

/** The book whose price the simulated PATCH requests change. */
const PATCHED_ID = 44;
const PATCHED_PRICES = ["12.75", "13.50"] as const;

/** The book list for each price of the patched book, built once. */
const BOOK_LISTS: Book[][] = PATCHED_PRICES.map((price) =>
  BOOKS.map((book) => (book.id === PATCHED_ID ? Object.assign({}, book, { price }) : book)),
);

const NEW_BOOK: Book = {
  id: 121,
  title: "Los detectives salvajes",
  price: "19.80",
  author: 6,
  published: "1998-10-01",
};

/** One loop of simulated traffic; each request changes the table the way the real API would. */
const SCRIPT: RequestEvent[] = [
  { method: "GET", path: "/books?page=2", status: 200, ms: 34 },
  { method: "PATCH", path: "/books/44", status: 200, ms: 41 },
  { method: "POST", path: "/books", status: 201, ms: 58 },
  { method: "GET", path: "/books/45", status: 200, ms: 22 },
  { method: "GET", path: "/stats/sales", status: 503, ms: 802 },
  { method: "DELETE", path: "/books/121", status: 204, ms: 18 },
];

/** Row highlighted after each request of the script (null: no row involved). */
const HIGHLIGHTS: Array<number | null> = [42, PATCHED_ID, NEW_BOOK.id, 45, null, null];

const STEP_MS = 2200;
const TOTAL_RECORDS = 120;
const ROW_HEIGHT = 35;
const VISIBLE_ROWS = 7;
/** How long rows take to move, fade out or slide in; matches the CSS durations below. */
const MOVE_MS = 500;

/** Colors tuned for the always-dark request toast. */
const TOAST_METHOD_COLORS: Record<Method, string> = {
  GET: "text-[#86D5AE]",
  POST: "text-[#9DBDF2]",
  PATCH: "text-[#D3B0EE]",
  DELETE: "text-[#F2A08F]",
};

interface PreviewState {
  rows: Book[];
  count: number;
  highlighted: number | null;
}

/** Table state after `step` requests (counting from the start, across loops). */
function stateAt(step: number): PreviewState {
  const position = step % SCRIPT.length;
  // Every PATCH flips the price of book 44, so the loop never repeats exactly.
  const patches = Math.floor(step / SCRIPT.length) + (position >= 1 ? 1 : 0);
  const books = BOOK_LISTS[patches % 2] ?? BOOKS;
  const withNew = position >= 2 && position <= 4;
  return {
    // The table shows seven rows; an eighth one is pushed below the edge and clipped.
    rows: withNew ? [NEW_BOOK, ...books] : books,
    count: TOTAL_RECORDS + (withNew ? 1 : 0),
    highlighted: HIGHLIGHTS[position] ?? null,
  };
}

/** Advances through the script while the page is visible and motion is allowed. */
function useTrafficStep(): number {
  const reducedMotion = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reducedMotion) {
      return undefined;
    }
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        setStep((current) => current + 1);
      }
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [reducedMotion]);

  return reducedMotion ? 0 : step;
}

interface Slot {
  book: Book;
  /** Row position; rows glide to a new one when the list changes. */
  index: number;
  /** Removed rows stay for a moment, fading out in place. */
  leaving: boolean;
  /** Rows created by this step slide in from above. */
  entering: boolean;
}

/** Keeps removed rows on screen while they fade, so changes animate instead of jumping. */
function useSlots(rows: Book[], step: number): Slot[] {
  const [state, setState] = useState(() => ({
    step,
    slots: rows.map((book, index): Slot => ({ book, index, leaving: false, entering: false })),
  }));

  // Adjusting state while rendering (instead of in an effect) avoids a frame without the change.
  if (state.step !== step) {
    const previous = new Map(state.slots.map((slot) => [slot.book.id, slot]));
    const current = new Set(rows.map((book) => book.id));
    const leaving = state.slots
      .filter((slot) => !slot.leaving && !current.has(slot.book.id))
      .map((slot): Slot => ({
        book: slot.book,
        index: slot.index,
        leaving: true,
        entering: false,
      }));
    setState({
      step,
      slots: [
        ...rows.map((book, index): Slot => ({
          book,
          index,
          leaving: false,
          entering: !previous.has(book.id),
        })),
        ...leaving,
      ],
    });
  }

  useEffect(() => {
    if (!state.slots.some((slot) => slot.leaving)) {
      return undefined;
    }
    const timer = setTimeout(
      () =>
        setState((latest) => ({
          step: latest.step,
          slots: latest.slots.filter((slot) => !slot.leaving),
        })),
      MOVE_MS,
    );
    return () => clearTimeout(timer);
  }, [state]);

  return state.slots;
}

const SIDEBAR = [
  { icon: NavOverview, labelKey: "nav.overview" },
  { icon: NavResources, labelKey: "nav.resources", active: true },
  { icon: NavEndpoints, labelKey: "nav.endpoints" },
  { icon: NavConsole, labelKey: "nav.console" },
  { icon: NavInspector, labelKey: "nav.inspector", live: true },
  { icon: NavSnapshots, labelKey: "nav.snapshots" },
  { icon: NavDocs, labelKey: "nav.docs" },
] as const;

const COLUMNS = "grid grid-cols-[48px_1.8fr_0.8fr_1fr_1fr]";
const EASE = "ease-[cubic-bezier(0.16,1,0.3,1)]";

function RequestToast({ event, leaving }: { event: RequestEvent; leaving: boolean }) {
  const failed = event.status >= 400;
  return (
    <div
      className={cn(
        "absolute top-0 left-0 inline-flex items-center gap-2.5 rounded-xl bg-[#0E1116] px-3.5 py-2.5 text-xs whitespace-nowrap text-[#EDEFF3] shadow-[0_16px_40px_rgb(14_17_22/0.25)] ring-1 ring-white/10 dark:bg-[#1C2026] dark:ring-white/15",
        leaving ? "animate-toast-out" : "animate-toast-in",
      )}
    >
      <span
        className={cn(
          "rounded-[5px] bg-[#262B33] px-1.5 py-0.5 font-mono font-semibold",
          TOAST_METHOD_COLORS[event.method],
        )}
      >
        {event.method}
      </span>
      <span className="font-mono">{event.path}</span>
      <span className={failed ? "text-[#F2A08F]" : "text-[#86D5AE]"}>
        {event.status} <span className="opacity-70">{event.ms} ms</span>
      </span>
    </div>
  );
}

/**
 * Decorative replica of the console showing a resource receiving live traffic. It is hidden
 * from assistive technology: the hero text already says what the product does.
 */
export function HeroPreview() {
  const { t } = useTranslation();
  const step = useTrafficStep();
  const state = stateAt(step);
  const slots = useSlots(state.rows, step);
  const event = SCRIPT[step % SCRIPT.length];
  const previousEvent = step > 0 ? SCRIPT[(step - 1) % SCRIPT.length] : undefined;
  const highlightIndex = state.rows.findIndex((book) => book.id === state.highlighted);

  return (
    <div aria-hidden className="relative h-full select-none">
      {/* Dotted strip to the left of the window, as in the design. */}
      <div className="absolute top-10 -left-2.5 hidden h-[480px] w-[70px] bg-[radial-gradient(var(--color-dot-strong)_1.3px,transparent_1.3px)] bg-size-[16px_16px] lg:block" />

      <div className="absolute top-0 left-0 lg:left-10">
        <div className="flex h-[480px] w-[760px] overflow-hidden rounded-[18px] border border-line bg-surface shadow-[0_30px_80px_rgb(14_17_22/0.14)] sm:h-[560px] sm:w-[900px]">
          {/* Sidebar */}
          <div className="hidden w-[196px] flex-none flex-col gap-3.5 border-r border-line bg-canvas px-3 py-4 sm:flex">
            <Logo className="mx-1.5 h-[22px]" />
            <div className="flex h-[38px] items-center justify-between rounded-[10px] border border-line bg-surface px-2.5 text-[13px] font-semibold">
              <span className="flex items-center gap-2">
                <span className="size-[18px] rounded-[5px] bg-brand" />
                Bookstore
              </span>
              <IconSelector className="size-3.5 text-fg-subtle" />
            </div>
            <div className="flex flex-col gap-0.5">
              {SIDEBAR.map((item) => (
                <span
                  key={item.labelKey}
                  className={cn(
                    "flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[13px]",
                    "active" in item
                      ? "bg-brand-soft font-semibold text-brand-soft-fg"
                      : "text-fg-muted",
                  )}
                >
                  <item.icon className="size-[15px]" />
                  <span className="flex-1">{t(item.labelKey)}</span>
                  {"live" in item && (
                    <span className="relative flex size-1.5">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-70" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-success" />
                    </span>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Main area */}
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-[52px] flex-none items-center gap-3 border-b border-line px-[18px] text-[13px]">
              <span className="text-fg-subtle">Bookstore / {t("nav.resources")} /</span>
              <span className="font-semibold">books</span>
              <span className="ml-3 inline-flex h-[30px] items-center gap-2 rounded-lg border border-line bg-canvas pr-1.5 pl-2.5 font-mono text-xs">
                …/m/<span className="text-brand-text">k3x9q2</span>
                <span className="rounded-[5px] bg-subtle px-1.5 py-0.5 font-sans text-[11px]">
                  {t("landing.preview.copy")}
                </span>
              </span>
              <span className="ml-auto rounded-md border border-line px-2 py-1 font-mono text-[11px] text-fg-subtle">
                Ctrl K
              </span>
            </div>

            <div className="flex flex-col gap-3.5 px-[22px] pt-[18px]">
              <div className="flex items-center gap-2.5">
                <span className="text-[22px] font-bold tracking-[-0.03em]">books</span>
                <span className="flex items-center gap-1 text-xs text-fg-subtle">
                  <RollingValue value={String(state.count)} />
                  {t("landing.preview.records")}
                </span>
                <span className="ml-auto inline-flex h-8 items-center rounded-[9px] bg-brand px-3 text-xs font-semibold text-brand-fg">
                  {t("landing.preview.regenerate")}
                </span>
              </div>
              <div className="flex gap-5 border-b border-line text-[13px]">
                <span className="pb-2.5 text-fg-muted">{t("landing.preview.schema")}</span>
                <span className="-mb-px border-b-2 border-brand pb-2.5 font-semibold">
                  {t("landing.preview.data")}
                </span>
                <span className="pb-2.5 text-fg-muted">
                  {t("landing.preview.generatedEndpoints")}
                </span>
                <span className="pb-2.5 text-fg-muted">{t("landing.preview.settings")}</span>
              </div>
            </div>

            <div className="flex-1 bg-[radial-gradient(var(--color-dot)_1px,transparent_1px)] bg-size-[16px_16px] px-[22px] py-4">
              <div className="overflow-hidden rounded-xl border border-line bg-surface text-xs">
                <div
                  className={cn(
                    COLUMNS,
                    "border-b border-line bg-canvas font-mono text-[11px] text-fg-subtle",
                  )}
                >
                  {["id", "title", "price", "authorId", "publishedAt"].map((column) => (
                    <span key={column} className="px-3 py-[9px]">
                      {column}
                    </span>
                  ))}
                </div>

                <div
                  className="relative overflow-hidden"
                  style={{ height: ROW_HEIGHT * VISIBLE_ROWS }}
                >
                  {/* Highlight that glides to the row each request touches. */}
                  <div
                    className={cn(
                      COLUMNS,
                      "absolute inset-x-0 top-0 bg-brand-soft/60 transition-[transform,opacity] duration-500",
                      EASE,
                      highlightIndex < 0 && "opacity-0",
                    )}
                    style={{
                      height: ROW_HEIGHT,
                      transform: `translateY(${Math.max(highlightIndex, 0) * ROW_HEIGHT}px)`,
                    }}
                  >
                    <span />
                    <span className="shadow-[inset_0_0_0_1.5px_var(--color-brand)]" />
                  </div>

                  {slots.map((slot) => (
                    <div
                      key={slot.book.id}
                      className={cn(
                        COLUMNS,
                        "absolute inset-x-0 top-0 items-center border-b border-subtle transition-[transform,opacity] duration-500",
                        EASE,
                        slot.leaving && "opacity-0",
                      )}
                      style={{
                        height: ROW_HEIGHT,
                        transform: `translateY(${slot.index * ROW_HEIGHT}px)`,
                      }}
                    >
                      <span
                        className={cn(
                          "px-3 font-mono text-fg-subtle",
                          slot.entering && "animate-row-in",
                        )}
                      >
                        {slot.book.id}
                      </span>
                      <span className={cn("truncate px-3", slot.entering && "animate-row-in")}>
                        {slot.book.title}
                      </span>
                      <RollingValue
                        value={slot.book.price}
                        className={cn("px-3 font-mono", slot.entering && "animate-row-in")}
                      />
                      <span className={cn("px-3", slot.entering && "animate-row-in")}>
                        <span className="inline-flex rounded-md bg-subtle px-2 py-[3px] text-[11px]">
                          authors/{slot.book.author}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "px-3 font-mono text-fg-muted",
                          slot.entering && "animate-row-in",
                        )}
                      >
                        {slot.book.published}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live request toasts; the previous one floats away as the next arrives. */}
        <div className="absolute top-[492px] left-0 sm:top-[430px] sm:-left-9">
          {previousEvent && <RequestToast key={step - 1} event={previousEvent} leaving />}
          {event && <RequestToast key={step} event={event} leaving={false} />}
        </div>
      </div>
    </div>
  );
}
