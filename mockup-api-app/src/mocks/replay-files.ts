import type { Schemas } from "@/lib/api/client";

type ReplayFile = Schemas["StreamReplayFileResponse"];

/** Most a file may weigh, and most events it may hold. */
export const MAX_REPLAY_BYTES = 10 * 1024 * 1024;
export const MAX_REPLAY_EVENTS = 50_000;
/** Events shown from a file once read. */
const SAMPLE_SIZE = 3;
const TIME_KEYS = ["at", "timestamp"];

export interface StoredReplayFile extends ReplayFile {
  /** Every event read, to play back. */
  all: Record<string, unknown>[];
}

/** Files uploaded, by id; kept in memory, as the server would keep them in storage. */
export const replayFiles = new Map<string, StoredReplayFile>();

type Read = Omit<ReplayFile, "id" | "name">;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The time an event carries in "at" or "timestamp", as milliseconds. */
function timeOf(event: Record<string, unknown>): number | null {
  for (const key of TIME_KEYS) {
    const value = event[key];
    if (typeof value === "string" || typeof value === "number") {
      const time = typeof value === "number" ? value : Date.parse(value);
      if (Number.isFinite(time)) return time;
    }
  }
  return null;
}

/** A CSV cell as the type it reads as: a number, true or false, null when empty, else text. */
function cellValue(cell: string): unknown {
  if (cell === "") return null;
  if (cell === "true" || cell === "false") return cell === "true";
  const number = Number(cell);
  return Number.isFinite(number) && /^-?\d/.test(cell) ? number : cell;
}

/** Splits a CSV line into cells, with "quoted, cells" and "" for a quote inside one. */
function cellsOf(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  return cells.map((value) => value.trim());
}

function summed(
  format: ReplayFile["format"],
  read: { event: Record<string, unknown>; time: number | null }[],
  skipped: ReplayFile["skipped"],
): Read & { all: Record<string, unknown>[] } {
  const times = read.flatMap((entry) => (entry.time === null ? [] : [entry.time]));
  const timed = times.length > 0 && times.length === read.length;
  const first = timed ? Math.min(...times) : 0;
  const last = timed ? Math.max(...times) : 0;
  return {
    format,
    events: read.length,
    durationSeconds: timed ? Math.round((last - first) / 1000) : null,
    skipped: skipped.slice(0, 20),
    sample: read.slice(0, SAMPLE_SIZE).map((entry) => entry.event),
    all: read.map((entry) => entry.event),
  };
}

/** Reads NDJSON: one object per line, or {"at", "event"} as recordings are. */
function readNdjson(lines: string[]) {
  const read: { event: Record<string, unknown>; time: number | null }[] = [];
  const skipped: ReplayFile["skipped"] = [];
  lines.forEach((line, index) => {
    if (line.trim() === "") return;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      skipped.push({ line: index + 1, reason: "INVALID_JSON" });
      return;
    }
    if (!isObject(value)) {
      skipped.push({ line: index + 1, reason: "NOT_AN_OBJECT" });
      return;
    }
    const recorded = isObject(value.event) && typeof value.at === "string";
    const event = recorded && isObject(value.event) ? value.event : value;
    read.push({ event, time: timeOf(value) });
  });
  return summed("NDJSON", read, skipped);
}

/** Reads CSV with a header row; each row becomes an event with the header's names. */
function readCsv(lines: string[]) {
  const [header = "", ...rows] = lines;
  const names = cellsOf(header);
  const read: { event: Record<string, unknown>; time: number | null }[] = [];
  const skipped: ReplayFile["skipped"] = [];
  rows.forEach((line, index) => {
    if (line.trim() === "") return;
    const cells = cellsOf(line);
    if (cells.length !== names.length) {
      skipped.push({ line: index + 2, reason: "WRONG_COLUMNS" });
      return;
    }
    const event = Object.fromEntries(
      names.map((name, column) => [name, cellValue(cells[column] ?? "")]),
    );
    read.push({ event, time: timeOf(event) });
  });
  return summed("CSV", read, skipped);
}

/** Reads a file of events, or says why it cannot. */
export function readReplayFile(
  name: string,
  content: string,
): (Read & { all: Record<string, unknown>[] }) | { problem: string } {
  if (content.length > MAX_REPLAY_BYTES) return { problem: "The file is over 10 MB." };
  const lines = content.split(/\r?\n/);
  const csv = name.toLowerCase().endsWith(".csv") || !content.trimStart().startsWith("{");
  const read = csv ? readCsv(lines) : readNdjson(lines);
  if (read.events === 0) return { problem: "No event could be read from the file." };
  if (read.events > MAX_REPLAY_EVENTS) return { problem: "The file has over 50000 events." };
  return read;
}
