/** Name of the window event that tells the feed an event was sent by hand. */
const SENT = "mockup:stream-event-sent";

interface Sent {
  streamId: string;
  event: Record<string, unknown>;
}

/** Tells whoever shows the stream's events that one was sent by hand, so it shows at once. */
export function announceSent(streamId: string, event: Record<string, unknown>) {
  globalThis.dispatchEvent(new CustomEvent<Sent>(SENT, { detail: { streamId, event } }));
}

/** Listens for events sent by hand to one stream; returns what stops listening. */
export function onSent(streamId: string, listener: (event: Record<string, unknown>) => void) {
  const handle = (raw: Event) => {
    if (!(raw instanceof CustomEvent)) return;
    const detail: unknown = raw.detail;
    if (
      typeof detail === "object" &&
      detail !== null &&
      "streamId" in detail &&
      "event" in detail &&
      detail.streamId === streamId &&
      typeof detail.event === "object" &&
      detail.event !== null
    ) {
      listener(Object.fromEntries(Object.entries(detail.event)));
    }
  };
  globalThis.addEventListener(SENT, handle);
  return () => globalThis.removeEventListener(SENT, handle);
}
