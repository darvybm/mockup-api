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

export interface MockState {
  users: StoredUser[];
  projects: StoredProject[];
  endpoints: Endpoint[];
  resources: StoredResource[];
  streams: StoredStream[];
  webhooks: StoredWebhook[];
  webhookDeliveries: StoredWebhookDelivery[];
  /** Id of the signed-in user, standing in for the server session. */
  sessionUserId: string | null;
}
