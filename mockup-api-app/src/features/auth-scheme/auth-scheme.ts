import { z } from "zod";

import type { Schemas } from "@/lib/api/client";

/** An authentication scheme, or none. */
export type AuthType = Schemas["AuthSettingsRequest"]["type"];
export type AuthSettingsResponse = Schemas["AuthSettingsResponse"];
export type AuthSettingsRequest = Schemas["AuthSettingsRequest"];

export const AUTH_TYPES: readonly AuthType[] = ["NONE", "API_KEY", "BEARER", "BASIC"];
/** The schemes an endpoint with its own authentication can use. */
export const AUTH_SCHEMES: readonly AuthType[] = ["API_KEY", "BEARER", "BASIC"];

/** Same limit as the server: HS256 needs a key of at least 256 bits. */
export const MIN_JWT_SECRET_BYTES = 32;
export const DEFAULT_API_KEY_HEADER = "X-API-Key";

/** What is being edited. Secrets are empty unless the user types a new one. */
export interface AuthDraft {
  type: AuthType;
  apiKeyHeader: string;
  apiKeyValue: string;
  jwtSecret: string;
  basicUsername: string;
  basicPassword: string;
}

/** Which secrets the server already keeps, so that an empty field means "keep it". */
export interface AuthConfigured {
  apiKeyValue: boolean;
  jwtSecret: boolean;
  basicPassword: boolean;
}

export const NOTHING_CONFIGURED: AuthConfigured = {
  apiKeyValue: false,
  jwtSecret: false,
  basicPassword: false,
};

export function authDraftOf(
  auth: AuthSettingsResponse | null | undefined,
  type: AuthType = auth?.type ?? "NONE",
): AuthDraft {
  return {
    type,
    apiKeyHeader: auth?.apiKeyHeader ?? DEFAULT_API_KEY_HEADER,
    apiKeyValue: "",
    jwtSecret: "",
    basicUsername: auth?.basicUsername ?? "",
    basicPassword: "",
  };
}

/** The secrets kept by the server, counted only when the saved scheme is the one being edited. */
export function configuredFor(
  saved: AuthSettingsResponse | null | undefined,
  type: AuthType,
): AuthConfigured {
  if (!saved || saved.type !== type) return NOTHING_CONFIGURED;
  return {
    apiKeyValue: saved.apiKeyConfigured,
    jwtSecret: saved.jwtSecretConfigured,
    basicPassword: saved.basicPasswordConfigured,
  };
}

/** Length of a text in UTF-8 bytes, as the server measures secrets. */
export const byteLength = (text: string) => new TextEncoder().encode(text).length;

export type AuthErrorKey = "errors.required" | "settings.auth.secretTooShort";
export type AuthErrors = Partial<Record<keyof AuthDraft, AuthErrorKey>>;

/** The same checks as the server, as translation keys by field. */
export function authErrors(draft: AuthDraft, configured: AuthConfigured): AuthErrors {
  const errors: AuthErrors = {};
  if (draft.type === "API_KEY") {
    if (!draft.apiKeyHeader.trim()) errors.apiKeyHeader = "errors.required";
    if (!draft.apiKeyValue && !configured.apiKeyValue) errors.apiKeyValue = "errors.required";
  }
  if (
    draft.type === "BEARER" &&
    (draft.jwtSecret || !configured.jwtSecret) &&
    byteLength(draft.jwtSecret) < MIN_JWT_SECRET_BYTES
  ) {
    errors.jwtSecret = "settings.auth.secretTooShort";
  }
  if (draft.type === "BASIC") {
    if (!draft.basicUsername.trim()) errors.basicUsername = "errors.required";
    if (!draft.basicPassword && !configured.basicPassword) errors.basicPassword = "errors.required";
  }
  return errors;
}

/** The request for the server: only the fields of the scheme, and only the secrets typed. */
export function toAuthRequest(draft: AuthDraft): AuthSettingsRequest {
  const body: AuthSettingsRequest = { type: draft.type };
  if (draft.type === "API_KEY") {
    body.apiKeyHeader = draft.apiKeyHeader.trim();
    if (draft.apiKeyValue) body.apiKeyValue = draft.apiKeyValue;
  }
  if (draft.type === "BEARER" && draft.jwtSecret) body.jwtSecret = draft.jwtSecret;
  if (draft.type === "BASIC") {
    body.basicUsername = draft.basicUsername.trim();
    if (draft.basicPassword) body.basicPassword = draft.basicPassword;
  }
  return body;
}

/** A random URL-safe secret, for API keys and JWT secrets. */
export function randomSecret(bytes: number): string {
  const values = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...values))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** The draft as a form field. */
export const authDraftSchema = z.object({
  type: z.enum(["NONE", "API_KEY", "BEARER", "BASIC"]),
  apiKeyHeader: z.string(),
  apiKeyValue: z.string(),
  jwtSecret: z.string(),
  basicUsername: z.string(),
  basicPassword: z.string(),
});

/** What the server keeps for an endpoint with its own authentication, or null. */
export const savedAuthSchema = z.custom<AuthSettingsResponse | null>();

/**
 * Checks an endpoint's own authentication when its mode is "custom": a scheme must be chosen and
 * its credentials given, unless the server already keeps them.
 */
export function checkCustomAuth(
  values: { authMode: string; auth: AuthDraft; authSaved: AuthSettingsResponse | null },
  context: z.RefinementCtx,
) {
  if (values.authMode !== "CUSTOM") return;
  if (values.auth.type === "NONE") {
    context.addIssue({ code: "custom", path: ["auth", "type"], message: "errors.required" });
    return;
  }
  const errors = authErrors(values.auth, configuredFor(values.authSaved, values.auth.type));
  for (const [key, message] of Object.entries(errors)) {
    context.addIssue({ code: "custom", path: ["auth", key], message });
  }
}
