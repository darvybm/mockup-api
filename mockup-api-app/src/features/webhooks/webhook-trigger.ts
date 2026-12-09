import type { Schemas } from "@/lib/api/client";

type Trigger = Schemas["WebhookTrigger"];
export type TriggerKind = Trigger["kind"];
export type ResourceEvent = Schemas["WebhookResourceEvent"];

export const TRIGGER_KINDS: readonly TriggerKind[] = ["RESOURCE", "STREAM", "SCHEDULE", "MANUAL"];
export const RESOURCE_EVENTS: readonly ResourceEvent[] = ["CREATED", "UPDATED", "DELETED"];
/** A schedule sends at most every 10 seconds, at least once a week. */
export const EVERY_MIN = 10;
export const EVERY_MAX = 7 * 24 * 3600;

/** What a webhook's event is called before anyone names it: "reviews.created", "schedule.tick"… */
export function defaultEventType(trigger: Trigger): string {
  switch (trigger.kind) {
    case "RESOURCE": {
      const slug = trigger.resourcePath.slice(1).replaceAll("/", ".");
      return `${slug}.${trigger.events[0]?.toLowerCase() ?? "created"}`;
    }
    case "STREAM": {
      return trigger.eventType ?? "update";
    }
    case "SCHEDULE": {
      return "schedule.tick";
    }
    case "MANUAL": {
      break;
    }
  }
  return "manual.sent";
}

/** A trigger of a kind, starting from what the project has. */
export function triggerOf(
  kind: TriggerKind,
  resources: readonly { basePath: string }[],
  streams: readonly { id: string }[],
): Trigger {
  switch (kind) {
    case "RESOURCE": {
      return { kind, resourcePath: resources[0]?.basePath ?? "", events: ["CREATED"] };
    }
    case "STREAM": {
      return { kind, streamId: streams[0]?.id ?? "", eventType: null };
    }
    case "SCHEDULE": {
      return { kind, everySeconds: 3600 };
    }
    case "MANUAL": {
      break;
    }
  }
  return { kind: "MANUAL" };
}

export type TriggerProblem = "resource" | "events" | "stream" | "every";

/** What keeps a trigger from being complete. */
export function triggerProblem(trigger: Trigger): TriggerProblem | null {
  switch (trigger.kind) {
    case "RESOURCE": {
      if (!trigger.resourcePath) return "resource";
      return trigger.events.length === 0 ? "events" : null;
    }
    case "STREAM": {
      return trigger.streamId ? null : "stream";
    }
    case "SCHEDULE": {
      const every = trigger.everySeconds;
      return Number.isInteger(every) && every >= EVERY_MIN && every <= EVERY_MAX ? null : "every";
    }
    case "MANUAL": {
      break;
    }
  }
  return null;
}
