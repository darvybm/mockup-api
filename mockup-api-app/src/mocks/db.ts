import { createSeed } from "./seed";
import type { MockState } from "./types";

const STORAGE_KEY = "mockupapi:mock-db";

/**
 * Version of the sample data. Bump it whenever seed.ts changes (new sample projects, new fields):
 * browsers holding an older saved state then start over from the new sample data on their own.
 */
const SEED_VERSION = 19;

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
        return parsed.state;
      }
    }
  } catch {
    // Unreadable data falls back to the sample set below.
  }
  return createSeed();
}

let state: MockState = load();

export const db = {
  get state(): MockState {
    return state;
  },

  /** Saves the current state; call it after every change. */
  commit(): void {
    const saved: SavedState = { version: SEED_VERSION, state };
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(saved));
  },

  reset(): void {
    state = createSeed();
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  },
};
