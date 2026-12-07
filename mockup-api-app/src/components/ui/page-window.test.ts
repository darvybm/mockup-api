import { describe, expect, it } from "vitest";

import { pageWindow } from "./page-window";

describe("page window", () => {
  it("shows the ends and the pages around the current one", () => {
    expect(pageWindow(0, 1)).toEqual([0]);
    expect(pageWindow(0, 4)).toEqual([0, 1, 2, 3]);
    expect(pageWindow(5, 10)).toEqual([0, null, 4, 5, 6, null, 9]);
    expect(pageWindow(2, 10)).toEqual([0, 1, 2, 3, null, 9]);
  });
});
