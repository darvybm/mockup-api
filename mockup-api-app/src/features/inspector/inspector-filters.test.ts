import { describe, expect, it } from "vitest";

import {
  acceptsLiveRequests,
  NO_FILTERS,
  timelineWindow,
  toLocalInput,
  toQuery,
  UNMATCHED,
} from "./inspector-filters";

const now = Date.parse("2026-12-07T12:00:00Z");

describe("inspector filters", () => {
  it("sends nothing without filters", () => {
    expect(toQuery(NO_FILTERS, now)).toEqual({
      from: undefined,
      to: undefined,
      endpointId: undefined,
      unmatched: undefined,
      responseId: undefined,
      text: undefined,
    });
  });

  it("resolves relative ranges against now", () => {
    expect(toQuery({ ...NO_FILTERS, range: "1h" }, now).from).toBe("2026-12-07T11:00:00.000Z");
  });

  it("asks for unmatched requests instead of an endpoint id", () => {
    const query = toQuery({ ...NO_FILTERS, endpointId: UNMATCHED, text: "  lucia " }, now);
    expect(query.unmatched).toBe(true);
    expect(query.endpointId).toBeUndefined();
    expect(query.text).toBe("lucia");
  });

  it("takes live requests only when the server is not needed to filter them", () => {
    expect(acceptsLiveRequests({ ...NO_FILTERS, range: "15m" })).toBe(true);
    expect(acceptsLiveRequests({ ...NO_FILTERS, text: "x" })).toBe(false);
    expect(acceptsLiveRequests({ ...NO_FILTERS, endpointId: UNMATCHED })).toBe(false);
  });

  it("spans the timeline over the range or the requests shown", () => {
    const hour = 60 * 60_000;
    expect(timelineWindow({ ...NO_FILTERS, range: "1h" }, [], now)).toEqual({
      from: now - hour,
      to: now,
    });
    const old = new Date(now - 3 * hour).toISOString();
    expect(timelineWindow(NO_FILTERS, [old], now)).toEqual({ from: now - 3 * hour, to: now });
    // A few recent requests still get a 15 minute window.
    expect(timelineWindow(NO_FILTERS, [], now).from).toBe(now - 15 * 60_000);
  });

  it("writes instants as local datetime values", () => {
    const local = new Date(2026, 11, 7, 9, 5, 42).getTime();
    expect(toLocalInput(local)).toBe("2026-12-07T09:05");
  });
});
