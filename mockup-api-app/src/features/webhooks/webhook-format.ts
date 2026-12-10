import type { TFunction } from "i18next";

import type { WebhookSchema, WebhookSummary, WebhookTrigger } from "./api";
import { triggerProblem } from "./webhook-trigger";

const OR = new Intl.ListFormat("es", { type: "disjunction" });

/** How often a schedule sends: "Cada hora", "Cada 15 minutos", "Cada 30 segundos". */
function everyLabel(seconds: number, t: TFunction) {
  if (seconds % 3600 === 0) return t("webhooks.trigger.everyHours", { count: seconds / 3600 });
  if (seconds % 60 === 0) return t("webhooks.trigger.everyMinutes", { count: seconds / 60 });
  return t("webhooks.trigger.everySeconds", { count: seconds });
}

/**
 * When a webhook is sent, as a sentence: "Cuando se crea un registro en Reseñas", "Cuando
 * Repartidores envía order.delivered", "Cada hora", "Solo cuando lo envías tú".
 */
export function triggerLabel(
  trigger: WebhookTrigger,
  /** A stream's name; null when it no longer exists, undefined while the list loads. */
  names: { resource?: string; stream?: string | null },
  t: TFunction,
) {
  switch (trigger.kind) {
    case "RESOURCE": {
      return t("webhooks.trigger.resource", {
        events: OR.format(trigger.events.map((event) => t(`webhooks.trigger.events.${event}`))),
        name: names.resource ?? trigger.resourcePath,
      });
    }
    case "STREAM": {
      const name =
        names.stream === null ? t("webhooks.trigger.missingStream") : (names.stream ?? "…");
      return trigger.eventType === null
        ? t("webhooks.trigger.streamAny", { name })
        : t("webhooks.trigger.stream", { name, type: trigger.eventType });
    }
    case "SCHEDULE": {
      return everyLabel(trigger.everySeconds, t);
    }
    case "MANUAL": {
      break;
    }
  }
  return t("webhooks.trigger.manual");
}

/** Deliveries in the last 24 hours and how many of them the app answered with 2xx. */
export function deliveriesOf(webhook: WebhookSummary) {
  const ok = webhook.recent.reduce((sum, bucket) => sum + bucket.ok, 0);
  const failed = webhook.recent.reduce((sum, bucket) => sum + bucket.failed, 0);
  const total = ok + failed;
  return { ok, failed, total, rate: total > 0 ? (ok / total) * 100 : null };
}

/** The address without its scheme, as the cards show it. */
export const shortUrl = (url: string) => url.replace(/^\w+:\/\//, "");

/** Whether a webhook can be sent to this address. */
export function isHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export type SettingsProblem = "name" | "url" | "trigger";

/** What keeps a webhook's settings from being saved. */
export function settingsProblems(
  schema: Pick<WebhookSchema, "name" | "url" | "trigger">,
): SettingsProblem[] {
  return [
    ...(schema.name.trim() ? [] : (["name"] as const)),
    ...(isHttpUrl(schema.url.trim()) ? [] : (["url"] as const)),
    ...(triggerProblem(schema.trigger) ? (["trigger"] as const) : []),
  ];
}
