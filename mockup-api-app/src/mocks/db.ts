import { createSeed } from "./seed";
import type { MockState } from "./types";

const STORAGE_KEY = "mockupapi:mock-db";

/**
 * Version of the sample data. Bump it whenever seed.ts changes (new sample projects, new fields):
 * browsers holding an older saved state then start over from the new sample data on their own.
 */
const SEED_VERSION = 40;

interface SavedState {
  version: number;
  state: MockState;
}

/**
 * In-memory stand-in for the server database. Changes are saved to localStorage so they survive
 * page reloads while designing; `reset()` restores the sample data.
 */
function load(): MockState {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved) {
      // Saved by this module from a SavedState value (or an older, unversioned MockState).
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      const parsed = JSON.parse(saved) as Partial<SavedState>;
      if (parsed.version === SEED_VERSION && parsed.state) {
        return normalized(parsed.state);
      }
      if (parsed.state) return withSession(createSeed(), parsed.state);
    }
  } catch {
    // Unreadable data falls back to the sample set below.
  }
  return createSeed();
}

/**
 * New sample data that keeps whoever was signed in, matched by username: a seed change should not
 * sign anyone out.
 */
function withSession(seed: MockState, old: Partial<MockState>): MockState {
  const username = old.users?.find((user) => user.id === old.sessionUserId)?.username;
  const user = username
    ? seed.users.find((candidate) => candidate.username === username)
    : undefined;
  if (user) seed.sessionUserId = user.id;
  return seed;
}

/** Saved data from before streams had event types and states, filled in with their defaults. */
function normalized(saved: MockState): MockState {
  saved.snapshots ??= [];
  saved.sequences ??= [];
  saved.tokens ??= [];
  saved.connections ??= [];
  saved.destinations ??= [];
  // Scenarios saved before they had parts are dropped; a first visit seeds new ones.
  saved.scenarios = (saved.scenarios ?? []).filter((scenario) => Array.isArray(scenario.endpoints));
  // "Usuario nuevo" became "Sin datos": the old preset and its seeded name follow.
  for (const scenario of saved.scenarios) {
    if ((scenario.preset as string | null) !== "NEW_USER") continue;
    scenario.preset = "EMPTY_DATA";
    if (scenario.name === "Usuario nuevo") {
      scenario.name = "Sin datos";
      scenario.slug = "sin-datos";
    }
  }
  // Destinations used to belong to streams only.
  for (const destination of saved.destinations) {
    const old = destination as typeof destination & { streamId?: string };
    if (old.streamId && !destination.ownerId) {
      destination.ownerKind = "stream";
      destination.ownerId = old.streamId;
      delete old.streamId;
    }
  }
  for (const project of saved.projects) {
    project.settings.autoSnapshots ??= true;
    project.settings.autoSnapshotsKeep ??= 10;
  }
  for (const stream of saved.streams) {
    stream.emitter.states ??= [];
    stream.fieldStates ??= {};
    for (const state of stream.emitter.states) state.silent ??= false;
    stream.notices ??= [];
    stream.typeField ??= "type";
    stream.eventName ??= "update";
    stream.noticeSamples ??= {};
    stream.replay ??= null;
    stream.seed ??= null;
    stream.playback ??= null;
    stream.run ??= null;
    stream.rhythm.stop ??= null;
    stream.controlKey ??= `ck_${crypto.randomUUID().replaceAll("-", "").slice(0, 24)}`;
  }
  return saved;
}

let state: MockState = load();

let quotaWarned = false;

export const db = {
  get state(): MockState {
    return state;
  },

  /** Saves the current state; call it after every change. */
  commit(): void {
    const saved: SavedState = { version: SEED_VERSION, state };
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch (error) {
      // Over the browser's storage quota the data stays in memory until the next reload, rather
      // than failing the request that changed it. The real server has no such limit.
      if (!quotaWarned)
        console.warn("Mock data exceeds localStorage; changes last until reload.", error);
      quotaWarned = true;
    }
  },

  reset(): void {
    state = createSeed();
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  },
};

// Saved at once, so new sample data stays the same from one reload to the next.
db.commit();
