import { useCallback, useEffect, useState } from "react";

/** Whether the user asked for less motion; live charts and feeds then stay still. */
export const prefersLessMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** An element's width, kept up to date: pass the returned ref to the element. */
export function useWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((element: T | null) => {
    if (!element) return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The chart never moves faster than this, however many events a stream sends. */
const FASTEST_TICK_MS = 700;
const SLOWEST_TICK_MS = 60_000;

/** How often the chart takes a new value for a stream sending this many events per minute. */
export const tickOf = (eventsPerMinute: number) =>
  Math.min(Math.max(60_000 / Math.max(eventsPerMinute, 1), FASTEST_TICK_MS), SLOWEST_TICK_MS);

/**
 * A plausible next value: pulled towards the recent mean, with noise of the same size as the
 * series' own. Counts stay whole and never go below zero.
 */
export function nextValue(values: readonly number[]): number {
  const last = values.at(-1) ?? 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / Math.max(values.length, 1);
  const spread = Math.sqrt(
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(values.length, 1),
  );
  const next = last + (mean - last) * 0.3 + (Math.random() - 0.5) * 1.6 * spread;
  return values.every(Number.isInteger)
    ? Math.max(0, Math.round(next))
    : Math.round(next * 100) / 100;
}

/**
 * A stream's chart values, moving while it runs: each tick drops the oldest value and adds a new
 * one. It stays still when paused or when the user prefers less motion. A new `from` key starts
 * over from `recent`, such as when the chart follows another entity.
 */
export function useLiveSeries(
  recent: number[],
  running: boolean,
  eventsPerMinute: number,
  from: string = "",
) {
  const [state, setState] = useState({ from, values: recent });
  if (state.from !== from) setState({ from, values: recent });
  useEffect(() => {
    if (!running || prefersLessMotion()) {
      return undefined;
    }
    const timer = setInterval(
      () =>
        setState((current) => ({
          ...current,
          values: [...current.values.slice(1), nextValue(current.values)],
        })),
      tickOf(eventsPerMinute),
    );
    return () => clearInterval(timer);
  }, [running, eventsPerMinute]);
  return state.from === from ? state.values : recent;
}

/**
 * The current time, a new value every so often while active; it holds its last value otherwise,
 * so what is counted from it stops too.
 */
export function useNow(intervalMs: number, active = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return undefined;
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs, active]);
  return now;
}

/** A few values around a rate, so a small chart of it starts with some movement. */
export const ratesAround = (rate: number, length: number) =>
  Array.from({ length }, (_, index) =>
    Math.max(0, Math.round(rate * (0.75 + ((index * 7919) % 50) / 100) * 100) / 100),
  );
