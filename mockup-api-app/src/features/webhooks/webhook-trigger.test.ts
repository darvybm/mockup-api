import { describe, expect, it } from "vitest";

import { settingsProblems } from "./webhook-format";
import { defaultEventType, triggerOf, triggerProblem } from "./webhook-trigger";

describe("defaultEventType", () => {
  it("names a resource's event after its path and first event", () => {
    expect(
      defaultEventType({ kind: "RESOURCE", resourcePath: "/shop/orders", events: ["UPDATED"] }),
    ).toBe("shop.orders.updated");
  });

  it("uses the stream's event type, or update for any", () => {
    expect(defaultEventType({ kind: "STREAM", streamId: "s", eventType: "battery.low" })).toBe(
      "battery.low",
    );
    expect(defaultEventType({ kind: "STREAM", streamId: "s", eventType: null })).toBe("update");
  });
});

describe("triggerOf", () => {
  it("starts from the project's first resource or stream", () => {
    expect(triggerOf("RESOURCE", [{ basePath: "/reviews" }], [])).toEqual({
      kind: "RESOURCE",
      resourcePath: "/reviews",
      events: ["CREATED"],
    });
    expect(triggerOf("STREAM", [], [{ id: "fleet" }])).toEqual({
      kind: "STREAM",
      streamId: "fleet",
      eventType: null,
    });
  });
});

describe("triggerProblem", () => {
  it("asks for a resource and at least one event", () => {
    expect(triggerProblem({ kind: "RESOURCE", resourcePath: "", events: ["CREATED"] })).toBe(
      "resource",
    );
    expect(triggerProblem({ kind: "RESOURCE", resourcePath: "/r", events: [] })).toBe("events");
  });

  it("keeps a schedule between 10 seconds and a week, in whole seconds", () => {
    expect(triggerProblem({ kind: "SCHEDULE", everySeconds: 9 })).toBe("every");
    expect(triggerProblem({ kind: "SCHEDULE", everySeconds: 10.5 })).toBe("every");
    expect(triggerProblem({ kind: "SCHEDULE", everySeconds: 8 * 24 * 3600 })).toBe("every");
    expect(triggerProblem({ kind: "SCHEDULE", everySeconds: 3600 })).toBeNull();
  });
});

describe("settingsProblems", () => {
  it("needs a name, an http address and a complete trigger", () => {
    expect(
      settingsProblems({
        name: " ",
        url: "ftp://x",
        trigger: { kind: "STREAM", streamId: "", eventType: null },
      }),
    ).toEqual(["name", "url", "trigger"]);
    expect(
      settingsProblems({ name: "A", url: "http://localhost:3000/h", trigger: { kind: "MANUAL" } }),
    ).toEqual([]);
  });
});
