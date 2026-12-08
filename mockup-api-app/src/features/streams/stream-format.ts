import type { TFunction } from "i18next";

import { mockBaseUrl } from "@/features/projects/api";

import type { StreamSummary } from "./api";
import { tickOf } from "./stream-live";

export const NUMBER = new Intl.NumberFormat("es", { maximumFractionDigits: 2 });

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
  const tick = tickOf(stream.eventsPerMinute);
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
