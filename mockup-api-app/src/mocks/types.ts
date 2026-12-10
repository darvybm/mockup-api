import type { Schemas } from "@/lib/api/client";

export type User = Schemas["UserResponse"];
export type Project = Schemas["ProjectResponse"];
export type Endpoint = Schemas["EndpointDetailResponse"];
export type EndpointResponse = Schemas["EndpointResponseDto"];
export type HttpMethod = Endpoint["method"];

/** Users keep their password in the mock store only; the API never returns it. */
export interface StoredUser extends User {
  password: string;
}

/** Projects and endpoints remember their owner, as the server does in its database. */
export interface StoredProject extends Project {
  ownerId: string;
}

/** A resource with its records, which the server keeps in its own table. */
export type StoredResource = Schemas["ResourceDetailResponse"] & {
  records: Record<string, unknown>[];
};

export type StoredStream = Omit<Schemas["StreamDetailResponse"], "totalPerMinute"> & {
  projectId: string;
};

/** A webhook and the project it belongs to. */
export type StoredWebhook = Schemas["WebhookDetailResponse"] & { projectId: string };

/** One attempt to deliver a webhook's event; its sibling attempts are found by event id. */
export type StoredWebhookDelivery = Omit<Schemas["WebhookDeliveryDetailResponse"], "attempts"> & {
  webhookId: string;
};

/** A snapshot's details; its records are kept apart (see snapshot-store.ts), they can be large. */
export type StoredSnapshot = Schemas["SnapshotSummaryResponse"] & { projectId: string };
export type StoredScenario = Schemas["ScenarioResponse"] & { projectId: string };

/** A connection with its secrets, which the server keeps and never sends back. */
export type StoredConnection = Schemas["ConnectionResponse"] & {
  projectId: string;
  secrets: Record<string, string>;
};

/** A stream destination; `tickedAt` is when its counters were last moved forward. */
/** What a destination sends: a stream's events, a resource's changes or a webhook's deliveries. */
export type DestinationOwner = "stream" | "resource" | "webhook";

export type StoredDestination = Schemas["DestinationResponse"] & {
  projectId: string;
  ownerKind: DestinationOwner;
  ownerId: string;
  tickedAt: string;
};

export type StoredSequence = Schemas["ScenarioSequenceRequest"] & {
  id: string;
  projectId: string;
  running: boolean;
  startedAt: string | null;
  createdAt: string;
};

export type StoredToken = Schemas["AccessTokenResponse"] & { userId: string };

export interface MockState {
  users: StoredUser[];
  projects: StoredProject[];
  endpoints: Endpoint[];
  resources: StoredResource[];
  streams: StoredStream[];
  webhooks: StoredWebhook[];
  webhookDeliveries: StoredWebhookDelivery[];
  snapshots: StoredSnapshot[];
  scenarios: StoredScenario[];
  sequences: StoredSequence[];
  tokens: StoredToken[];
  connections: StoredConnection[];
  destinations: StoredDestination[];
  /** Id of the signed-in user, standing in for the server session. */
  sessionUserId: string | null;
  /** When a remembered session ends; null for one that ends with the browser. */
  sessionExpiresAt?: string | null;
}
