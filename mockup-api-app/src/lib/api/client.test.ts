import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { problem, server } from "@/test/server";

import { ApiError, NETWORK_ERROR } from "./api-error";
import { api, CSRF_HEADER, request } from "./client";

const user = {
  id: "8b1f1c4e-2f4a-4a51-9a63-1d4b3c2e7f10",
  name: "Ana Torres",
  username: "ana",
  email: "ana@example.com",
  role: "USER",
  enabled: true,
};

describe("api client", () => {
  it("sends the CSRF cookie as a header on unsafe requests", async () => {
    document.cookie = "XSRF-TOKEN=token-123; path=/";
    let csrfHeader: string | null = null;
    server.use(
      http.post("*/api/auth/logout", ({ request: incoming }) => {
        csrfHeader = incoming.headers.get(CSRF_HEADER);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await request(api.POST("/api/auth/logout"));

    expect(csrfHeader).toBe("token-123");
  });

  it("does not send the CSRF header on safe requests", async () => {
    document.cookie = "XSRF-TOKEN=token-123; path=/";
    let csrfHeader: string | null = "unset";
    server.use(
      http.get("*/api/me", ({ request: incoming }) => {
        csrfHeader = incoming.headers.get(CSRF_HEADER);
        return HttpResponse.json(user);
      }),
    );

    await expect(request(api.GET("/api/me"))).resolves.toEqual(user);
    expect(csrfHeader).toBeNull();
  });

  it("turns problem details into an ApiError with field errors", async () => {
    server.use(
      http.post("*/api/auth/login", () =>
        problem(400, "validation-error", {
          title: "Invalid request",
          errors: [{ field: "username", message: "must not be blank" }],
        }),
      ),
    );

    const error = await request(
      api.POST("/api/auth/login", { body: { username: "", password: "secret" } }),
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      type: "validation-error",
      title: "Invalid request",
      fieldErrors: [{ field: "username", message: "must not be blank" }],
    });
  });

  it("reports unreachable servers as network errors", async () => {
    server.use(http.get("*/api/me", () => HttpResponse.error()));

    const error = await request(api.GET("/api/me")).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ type: NETWORK_ERROR, status: 0 });
  });
});
