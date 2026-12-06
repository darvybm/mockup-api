import { describe, expect, it } from "vitest";

import { relativeTime } from "./relative-time";

const NOW = Date.parse("2026-12-06T12:00:00Z");

describe("relativeTime", () => {
  it("picks the largest whole unit", () => {
    expect(relativeTime("2026-12-06T10:00:00Z", "es", NOW)).toBe("hace 2 horas");
    expect(relativeTime("2026-12-03T12:00:00Z", "es", NOW)).toBe("hace 3 días");
    expect(relativeTime("2026-11-22T12:00:00Z", "es", NOW)).toBe("hace 2 semanas");
  });

  it("says now for less than a minute", () => {
    expect(relativeTime("2026-12-06T11:59:30Z", "es", NOW)).toBe("ahora");
  });
});
