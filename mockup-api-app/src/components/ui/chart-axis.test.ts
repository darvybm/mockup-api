import { describe, expect, it } from "vitest";

import { axisOf } from "./chart-axis";

describe("axisOf", () => {
  it("starts at zero with round ticks", () => {
    expect(axisOf([3, 17, 42], "zero")).toEqual({ low: 0, high: 60, ticks: [0, 20, 40, 60] });
  });

  it("fits the values with round bounds", () => {
    expect(axisOf([55, 62.6, 75.85], "range")).toEqual({
      low: 50,
      high: 80,
      ticks: [50, 60, 70, 80],
    });
  });

  it("keeps whole steps for whole values", () => {
    expect(axisOf([2, 6, 10], "zero").ticks).toEqual([0, 5, 10, 15]);
    expect(axisOf([6, 6, 6], "zero").ticks).toEqual([0, 2, 4, 6, 8]);
  });

  it("gives a flat series some room", () => {
    const axis = axisOf([8, 8, 8], "range");
    expect(axis.high).toBeGreaterThan(axis.low);
  });
});
