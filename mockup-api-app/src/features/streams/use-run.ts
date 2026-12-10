import type { StreamDetail } from "./api";
import { useNow } from "./stream-live";

/**
 * How far a stream with a stop has gone, counted forward each second at its base rate from the
 * server's last count. It shows as finished on reaching the stop, without waiting for the server.
 */
export function useRun(stream: StreamDetail, run: NonNullable<StreamDetail["run"]>) {
  const stop = stream.rhythm.stop;
  const live = stream.status === "RUNNING" && !run.finished;
  const now = useNow(1000, live);
  const elapsed = live ? Math.max(0, (now - Date.parse(run.countedAt)) / 1000) : 0;
  const limit = stop ? (stop.kind === "EVENTS" ? stop.value : stop.value * 60) : 0;
  const sent = run.sent + Math.round((elapsed / 60) * stream.totalPerMinute);
  const seconds = run.seconds + elapsed;
  const done = stop ? (stop.kind === "EVENTS" ? sent : seconds) : 0;
  const finished = run.finished || (stop !== null && done >= limit);
  return {
    running: live && !finished,
    finished,
    sent: stop?.kind === "EVENTS" ? Math.min(sent, limit) : sent,
    seconds: stop?.kind === "MINUTES" ? Math.min(seconds, limit) : seconds,
    share: limit > 0 ? Math.min(1, done / limit) : 0,
  };
}
