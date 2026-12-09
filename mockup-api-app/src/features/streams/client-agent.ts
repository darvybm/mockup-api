import { IconCode, IconGlobe, IconServer, IconTerminal } from "@/components/icons";

/** What kind of program a client is: a browser, a command-line tool, a library or a service. */
export type AgentKind = "browser" | "cli" | "library" | "service";

/** The icon of each kind of program. */
export const AGENT_ICONS = {
  browser: IconGlobe,
  cli: IconTerminal,
  library: IconCode,
  service: IconServer,
} as const;

export interface Agent {
  kind: AgentKind;
  /** A readable name with its version, such as "Chrome 131" or "curl 8.11". */
  name: string;
}

/** Known programs, in the order they are tried: browsers first, as their agents name others. */
const KNOWN: ReadonlyArray<{ pattern: RegExp; kind: AgentKind; name: string }> = [
  { pattern: /Edg\/([\d.]+)/, kind: "browser", name: "Edge" },
  { pattern: /Firefox\/([\d.]+)/, kind: "browser", name: "Firefox" },
  { pattern: /Chrome\/([\d.]+)/, kind: "browser", name: "Chrome" },
  { pattern: /Version\/([\d.]+).*Safari/, kind: "browser", name: "Safari" },
  { pattern: /^curl\/([\d.]+)/, kind: "cli", name: "curl" },
  { pattern: /^websocat\/([\d.]+)/, kind: "cli", name: "websocat" },
  { pattern: /^HTTPie\/([\d.]+)/i, kind: "cli", name: "HTTPie" },
  { pattern: /^python-requests\/([\d.]+)/, kind: "library", name: "Python requests" },
  { pattern: /^python-httpx\/([\d.]+)/, kind: "library", name: "Python httpx" },
  { pattern: /^Python\/[\d.]+ websockets\/([\d.]+)/, kind: "library", name: "Python websockets" },
  { pattern: /^node\/([\d.]+)/, kind: "library", name: "Node.js" },
  { pattern: /^Go-http-client\/([\d.]+)/, kind: "library", name: "Go" },
  { pattern: /^okhttp\/([\d.]+)/, kind: "library", name: "OkHttp" },
  { pattern: /^kafka-connect[\w-]*\/([\d.]+)/, kind: "service", name: "Kafka Connect" },
];

/** Shortens a version to its first two parts: 131.0.6778 reads as 131.0. */
const short = (version: string) => version.split(".").slice(0, 2).join(".");

/** The program behind a user agent, in words a person recognizes. */
export function describeAgent(agent: string): Agent {
  for (const known of KNOWN) {
    const match = known.pattern.exec(agent);
    if (match) {
      const version = match[1] ? ` ${short(match[1])}` : "";
      return { kind: known.kind, name: `${known.name}${version}` };
    }
  }
  // Unknown: "tool/1.2" reads as "tool 1.2", anything else as it came.
  const [name = agent, version] = agent.split(/[\s(]/)[0]?.split("/") ?? [];
  return { kind: "library", name: version ? `${name} ${short(version)}` : name || agent };
}

/** How long a connection has lasted, in its two largest units: "2 h 14 min", "45 s". */
export function lasted(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
  if (minutes > 0) return `${minutes} min`;
  return `${seconds} s`;
}
