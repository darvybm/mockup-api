import { describe, expect, it } from "vitest";

import { emptyEndpoint, endpointFormSchema } from "../endpoints/editor/endpoint-form";
import {
  authDraftOf,
  authErrors,
  configuredFor,
  NOTHING_CONFIGURED,
  toAuthRequest,
} from "./auth-scheme";

describe("auth scheme", () => {
  it("asks for the credentials of the scheme unless the server keeps them", () => {
    const draft = { ...authDraftOf(null, "BASIC"), basicUsername: "root" };
    expect(authErrors(draft, NOTHING_CONFIGURED)).toEqual({ basicPassword: "errors.required" });
    const saved = {
      type: "BASIC" as const,
      apiKeyHeader: null,
      basicUsername: "root",
      apiKeyConfigured: false,
      jwtSecretConfigured: false,
      basicPasswordConfigured: true,
    };
    expect(authErrors(draft, configuredFor(saved, "BASIC"))).toEqual({});
    // A secret kept for another scheme does not count.
    expect(configuredFor(saved, "BEARER")).toEqual(NOTHING_CONFIGURED);
  });

  it("needs a JWT secret of at least 32 bytes", () => {
    const short = { ...authDraftOf(null, "BEARER"), jwtSecret: "short" };
    expect(authErrors(short, NOTHING_CONFIGURED).jwtSecret).toBe("settings.auth.secretTooShort");
    const long = { ...short, jwtSecret: "x".repeat(32) };
    expect(authErrors(long, NOTHING_CONFIGURED)).toEqual({});
  });

  it("sends only the fields of the scheme and the secrets typed", () => {
    const draft = { ...authDraftOf(null, "API_KEY"), basicUsername: "left over" };
    expect(toAuthRequest(draft)).toEqual({ type: "API_KEY", apiKeyHeader: "X-API-Key" });
  });

  it("validates the endpoint's own authentication only when it is custom", () => {
    const values = { ...emptyEndpoint("OK"), name: "Admin", pathTemplate: "/admin" };
    expect(endpointFormSchema.safeParse(values).success).toBe(true);
    const custom = endpointFormSchema.safeParse({ ...values, authMode: "CUSTOM" });
    expect(custom.success).toBe(false);
    expect(custom.error?.issues.map((issue) => issue.path.join("."))).toEqual(["auth.apiKeyValue"]);
  });
});
