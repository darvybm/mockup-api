import type { StreamSummary } from "./api";
import { useNow } from "./stream-live";

/**
 * Where a replay is now, counted forward each second from when its pass began. A looping replay
 * starts its next pass on its own and one that does not loop ends at its last event, without
 * waiting for the server to say so.
 */
export function usePlayback(
  stream: StreamSummary,
  playback: NonNullable<StreamSummary["playback"]>,
) {
  const loop = stream.replay?.loop ?? false;
  const length = playback.passSeconds;
  const live = stream.status === "RUNNING" && !playback.finished;
  const now = useNow(1000, live);
  const events = stream.replay?.events ?? 0;
  const elapsed = Math.max(0, (now - Date.parse(playback.passStartedAt)) / 1000);
  const laps = live && loop && length > 0 ? Math.floor(elapsed / length) : 0;
  const finished = playback.finished || (live && !loop && elapsed >= length);
  const seconds = finished ? length : Math.min(length, elapsed - laps * length);
  const share = length > 0 ? seconds / length : 0;
  const event = Math.min(events, Math.max(1, Math.ceil(share * events)));
  return {
    running: live && !finished,
    finished,
    pass: playback.pass + laps,
    events,
    seconds,
    share,
    event,
  };
}
