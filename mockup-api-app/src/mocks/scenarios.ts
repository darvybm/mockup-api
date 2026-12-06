const STORAGE_KEY = "mockupapi:mock-scenario";

/** Network conditions the mock API can simulate, to design every state of a screen. */
export const SCENARIOS = ["normal", "empty", "server-error", "slow"] as const;
export type Scenario = (typeof SCENARIOS)[number];

export const SLOW_DELAY_MS = 2500;

function isScenario(value: string | null): value is Scenario {
  return value !== null && (SCENARIOS as readonly string[]).includes(value);
}

export function currentScenario(): Scenario {
  const saved = globalThis.localStorage?.getItem(STORAGE_KEY) ?? null;
  return isScenario(saved) ? saved : "normal";
}

export function setScenario(scenario: Scenario): void {
  globalThis.localStorage?.setItem(STORAGE_KEY, scenario);
}
