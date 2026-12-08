import { describe, expect, it } from "vitest";

import { describeAgent, lasted } from "./client-agent";

describe("describeAgent", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0) Chrome/131", { kind: "browser", name: "Chrome 131" }],
    [
      "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/131.0.6778 Safari/537.36 Edg/131.0",
      { kind: "browser", name: "Edge 131.0" },
    ],
    ["curl/8.11", { kind: "cli", name: "curl 8.11" }],
    ["python-requests/2.32", { kind: "library", name: "Python requests 2.32" }],
    ["node/22 ws/8.18", { kind: "library", name: "Node.js 22" }],
    ["Go-http-client/2.0", { kind: "library", name: "Go 2.0" }],
    ["kafka-connect-sse/1.4", { kind: "service", name: "Kafka Connect 1.4" }],
  ])("reads %s", (agent, expected) => {
    expect(describeAgent(agent)).toEqual(expected);
  });

  it("keeps an unknown agent readable", () => {
    expect(describeAgent("my-poller/3.1.4 (linux)")).toEqual({
      kind: "library",
      name: "my-poller 3.1",
    });
    expect(describeAgent("Probe")).toEqual({ kind: "library", name: "Probe" });
  });
});

describe("lasted", () => {
  it("shows the two largest units", () => {
    expect(lasted(45_000)).toBe("45 s");
    expect(lasted(14 * 60_000)).toBe("14 min");
    expect(lasted((2 * 60 + 14) * 60_000)).toBe("2 h 14 min");
    expect(lasted(3 * 3_600_000)).toBe("3 h");
    expect(lasted((26 * 60 + 5) * 60_000)).toBe("1 d 2 h");
  });
});
