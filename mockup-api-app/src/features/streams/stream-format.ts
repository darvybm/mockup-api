import type { TFunction } from "i18next";

import { mockBaseUrl } from "@/features/projects/api";

import type { StreamSummary } from "./api";
import { tickOf } from "./stream-live";

/** "3:07": minutes and seconds. */
export const minutesOf = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

export const NUMBER = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });

/** A time of day as a feed line shows it: "14:03:27", with milliseconds when asked. */
export const clock = (at: Date, withMs = false) =>
  at.toLocaleTimeString("es", { hour12: false }) +
  (withMs ? `.${String(at.getMilliseconds()).padStart(3, "0")}` : "");

/** A value as it reads on a line: short, without quotes. */
export function brief(value: unknown): string {
  if (typeof value === "number") return NUMBER.format(value);
  if (typeof value === "string") return value.length > 18 ? `${value.slice(0, 17)}…` : value;
  if (value === null || typeof value === "boolean") return String(value);
  return Array.isArray(value) ? "[…]" : "{…}";
}

/** "8 ev/s" from 60 events a minute up, "6 ev/min" below. */
export function rateOf(eventsPerMinute: number, t: TFunction) {
  return eventsPerMinute >= 60
    ? t("streams.rate.perSecond", {
        count: NUMBER.format(Math.round((eventsPerMinute / 60) * 10) / 10),
      })
    : t("streams.rate.perMinute", { count: NUMBER.format(Math.round(eventsPerMinute)) });
}

/** How long ago each chart value arrived, for the tooltip: "Ahora", "Hace 4 s", "Hace 2 min". */
export function agoLabels(length: number, stream: StreamSummary, t: TFunction) {
  const tick = tickOf(stream.totalPerMinute);
  return Array.from({ length }, (_, index) => {
    const seconds = Math.round(((length - 1 - index) * tick) / 1000);
    if (seconds === 0) return t("streams.ago.now");
    return seconds < 60
      ? t("streams.ago.seconds", { count: seconds })
      : t("streams.ago.minutes", { count: Math.round(seconds / 60) });
  });
}

/** Where clients connect: ws(s):// for WebSocket streams, http(s):// for SSE. */
export function streamUrl(publicId: string, stream: StreamSummary) {
  const url = `${mockBaseUrl(publicId)}${stream.path}`;
  return stream.channel === "WEBSOCKET" ? url.replace(/^http/, "ws") : url;
}
