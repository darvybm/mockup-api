import { createSeed } from "./seed";
import type { MockState } from "./types";

const STORAGE_KEY = "mockupapi:mock-db";

/**
 * In-memory stand-in for the server database. Changes are saved to localStorage so they survive
 * page reloads while designing; `reset()` restores the sample data.
 */
function load(): MockState {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved) {
      // Saved by this module from a MockState value.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      return JSON.parse(saved) as MockState;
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
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
  },

  reset(): void {
    state = createSeed();
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  },
};
