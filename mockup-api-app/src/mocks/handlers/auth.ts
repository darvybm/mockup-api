import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  markBrowserSession,
  noContent,
  problem,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import type { StoredUser } from "../types";

/** How long "keep me signed in" keeps the session. */
const REMEMBER_DAYS = 7;

export function toUser({ password: _password, ...user }: StoredUser): Schemas["UserResponse"] {
  return user;
}

export const authHandlers = [
  http.get("/api/me", () => {
    const user = sessionUser();
    return user ? HttpResponse.json(toUser(user)) : unauthorized();
  }),

  http.post("/api/auth/login", async ({ request }) => {
    const body = await readJson<Partial<Schemas["LoginRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = new Validator()
      .required("username", body.username)
      .required("password", body.password)
      .response();
    if (invalid) {
      return invalid;
    }

    const username = body.username?.trim().toLowerCase();
    const user = db.state.users.find((candidate) => candidate.username === username);
    if (!user?.enabled || user.password !== body.password) {
      return problem(
        401,
        "invalid-credentials",
        "Invalid credentials",
        "Invalid username or password",
      );
    }

    db.state.sessionUserId = user.id;
    db.state.sessionExpiresAt = body.rememberMe
      ? new Date(Date.now() + REMEMBER_DAYS * 86_400_000).toISOString()
      : null;
    markBrowserSession(true);
    db.commit();
    return HttpResponse.json(toUser(user));
  }),

  http.post("/api/auth/logout", () => {
    db.state.sessionUserId = null;
    db.state.sessionExpiresAt = null;
    markBrowserSession(false);
    db.commit();
    return noContent();
  }),
];
