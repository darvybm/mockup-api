import { useState } from "react";

import { useRecords, useResources } from "@/features/resources/api";
import { useStreams } from "@/features/streams/api";

import type { WebhookTrigger } from "./api";
import { newEventId } from "./webhook-payload";

/** Records tried in turn as examples of a resource's events. */
const RECORDS = 10;

export interface TriggerSample {
  /** The event's id and moment, steady until another example is asked for. */
  id: string;
  at: Date;
  data: Record<string, unknown>;
  /** Whether "another example" has anything else to show. */
  canVary: boolean;
  next: () => void;
}

/**
 * An example of what triggers a webhook, to preview what it sends: one of the resource's records,
 * the stream's sample event, what a schedule carries, or the data set for sending it by hand.
 */
export function useTriggerSample(
  projectId: string,
  trigger: WebhookTrigger,
  manualData: Record<string, unknown>,
): TriggerSample {
  const resources = useResources(projectId).data;
  const streams = useStreams(projectId).data;
  const [turn, setTurn] = useState(0);
  const [stamp, setStamp] = useState(() => ({ id: newEventId(), at: new Date() }));
  const resource =
    trigger.kind === "RESOURCE"
      ? resources?.find((candidate) => candidate.basePath === trigger.resourcePath)
      : undefined;
  const records =
    useRecords(
      projectId,
      resource?.id ?? "",
      { page: 0, size: RECORDS, q: "" },
      resource !== undefined,
    ).data?.content ?? [];

  const next = () => {
    setTurn((current) => current + 1);
    setStamp({ id: newEventId(), at: new Date() });
  };

  const data = ((): Record<string, unknown> => {
    switch (trigger.kind) {
      case "RESOURCE": {
        return records[turn % Math.max(records.length, 1)] ?? {};
      }
      case "STREAM": {
        const stream = streams?.find((candidate) => candidate.id === trigger.streamId);
        if (!stream) return {};
        // With notices, the stream's own type field says which event it is.
        return stream.notices.length > 0
          ? { ...stream.sample, [stream.typeField]: trigger.eventType ?? stream.eventName }
          : stream.sample;
      }
      case "SCHEDULE": {
        return { everySeconds: trigger.everySeconds };
      }
      case "MANUAL": {
        break;
      }
    }
    return manualData;
  })();

  return { ...stamp, data, canVary: records.length > 1, next };
}
