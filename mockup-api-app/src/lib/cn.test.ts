import { describe, expect, it } from "vitest";

import { cn } from "./cn";

describe("cn", () => {
  it("skips falsy values", () => {
    expect(cn("px-2", false, null, undefined, "py-1")).toBe("px-2 py-1");
  });

  it("lets the last class win on conflicts", () => {
    expect(cn("h-10 w-full rounded-md", "w-44 rounded-xl")).toBe("h-10 w-44 rounded-xl");
  });

  it("understands the theme's own color tokens", () => {
    expect(cn("bg-surface text-fg", "bg-brand-soft")).toBe("text-fg bg-brand-soft");
  });

  it("keeps a text color and a font size together", () => {
    expect(cn("text-fg-muted", "text-[15px]")).toBe("text-fg-muted text-[15px]");
  });
});
