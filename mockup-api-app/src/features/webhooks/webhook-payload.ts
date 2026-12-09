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
 * The body a webhook sends for an event, wrapped as its envelope says: MockupAPI's
 * {id, type, created, data}, Stripe's event object or the bare data. A template (CUSTOM) is
 * rendered by renderTemplate instead; here it gets MockupAPI's.
 */
export function bodyOf(envelope: Envelope, event: WebhookEvent): unknown {
  switch (envelope) {
    case "STRIPE": {
      return {
        id: event.id,
        object: "event",
        api_version: "2024-06-20",
        created: Math.floor(event.at.getTime() / 1000),
        type: event.type,
        livemode: false,
        data: { object: event.data },
      };
    }
    case "NONE": {
      return event.data;
    }
    case "MOCKUPAPI":
    case "CUSTOM": {
      break;
    }
  }
  return { id: event.id, type: event.type, created: event.at.toISOString(), data: event.data };
}
