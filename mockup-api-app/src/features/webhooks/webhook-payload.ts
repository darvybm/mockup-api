import type { Schemas } from "@/lib/api/client";

type Envelope = Schemas["WebhookEnvelope"];

export interface WebhookEvent {
  id: string;
  type: string;
  at: Date;
  data: Record<string, unknown>;
}

/** A new event id, as the deliveries show it: "evt_" and 16 hex digits. */
export const newEventId = () => `evt_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;

/**
 * The body a webhook sends for an event, wrapped as its envelope says: the standard
 * {id, type, created, data} or the bare data. A template (CUSTOM) is rendered by renderTemplate
 * instead; here it gets the standard one.
 */
export function bodyOf(envelope: Envelope, event: WebhookEvent): unknown {
  if (envelope === "NONE") return event.data;
  return { id: event.id, type: event.type, created: event.at.toISOString(), data: event.data };
}
