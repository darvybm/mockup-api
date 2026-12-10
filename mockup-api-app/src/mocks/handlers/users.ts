import { http, HttpResponse } from "msw";

import type { Schemas } from "@/lib/api/client";

import { db } from "../db";
import {
  businessRule,
  conflict,
  forbidden,
  newId,
  noContent,
  notFound,
  nowIso,
  paginate,
  readJson,
  sessionUser,
  unauthorized,
  Validator,
} from "../http";
import { currentScenario } from "../scenarios";
import type { StoredToken, StoredUser } from "../types";
import { toUser } from "./auth";

const USERNAME = /^[A-Za-z0-9._-]+$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD = /^(?=.*[A-Za-z])(?=.*\d).{8,72}$/;
const PASSWORD_MESSAGE = "must be 8 to 72 characters long and contain a letter and a digit";

/** The signed-in administrator, or the error answer for anonymous users and regular users. */
function administrator() {
  const user = sessionUser();
  if (!user) {
    return unauthorized();
  }
  return user.role === "ADMIN" ? user : forbidden();
}

const activeAdmins = () => db.state.users.filter((user) => user.role === "ADMIN" && user.enabled);

function findUser(id: string | readonly string[] | undefined) {
  return db.state.users.find((user) => user.id === id);
}

const TOKEN_NAME_MAX = 60;
const MAX_TOKENS = 20;

/** A first visit finds one token in use, so the list shows how it looks. */
function seedTokens(user: StoredUser) {
  const key = `mockupapi:tokens-seeded-v1:${user.id}`;
  if (globalThis.localStorage?.getItem(key)) return;
  globalThis.localStorage?.setItem(key, "1");
  if (db.state.tokens.some((token) => token.userId === user.id)) return;
  const now = Date.now();
  db.state.tokens.push({
    id: newId(),
    userId: user.id,
    name: "CI de GitHub",
    prefix: "mk_7f3a",
    createdAt: new Date(now - 40 * 86_400_000).toISOString(),
    lastUsedAt: new Date(now - 2 * 3_600_000).toISOString(),
    expiresAt: new Date(now + 50 * 86_400_000).toISOString(),
  });
  db.commit();
}

const toToken = ({ userId: _u, ...token }: StoredToken) => token;

export const userHandlers = [
  http.put("/api/me", async ({ request }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const body = await readJson<Partial<Schemas["ProfileUpdateRequest"]>>(request);
    if (body instanceof Response) return body;
    const email = (body.email ?? "").trim().toLowerCase();
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, 80)
      .check("email", EMAIL.test(email), "must be a valid email")
      .response();
    if (invalid) return invalid;
    const taken = db.state.users.some(
      (other) => other.id !== user.id && other.email.toLowerCase() === email,
    );
    if (taken) return conflict("Another account uses that email");
    Object.assign(user, { name: (body.name ?? "").trim(), email, updatedAt: nowIso() });
    db.commit();
    return HttpResponse.json(toUser(user));
  }),

  http.get("/api/me/tokens", () => {
    const user = sessionUser();
    if (!user) return unauthorized();
    seedTokens(user);
    return HttpResponse.json(
      db.state.tokens
        .filter((token) => token.userId === user.id)
        .toSorted((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .map(toToken),
    );
  }),

  http.post("/api/me/tokens", async ({ request }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const body = await readJson<Partial<Schemas["AccessTokenRequest"]>>(request);
    if (body instanceof Response) return body;
    const days = body.expiresInDays ?? null;
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, TOKEN_NAME_MAX)
      .check(
        "expiresInDays",
        days === null || (Number.isInteger(days) && days >= 1 && days <= 365),
        "must be between 1 and 365, or null for never",
      )
      .response();
    if (invalid) return invalid;
    if (db.state.tokens.filter((token) => token.userId === user.id).length >= MAX_TOKENS) {
      return businessRule(`an account keeps at most ${MAX_TOKENS} tokens`);
    }
    const secret =
      crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const value = `mk_${secret}`;
    const now = nowIso();
    const token: StoredToken = {
      id: newId(),
      userId: user.id,
      name: (body.name ?? "").trim(),
      prefix: value.slice(0, 7),
      createdAt: now,
      lastUsedAt: null,
      expiresAt: days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString(),
    };
    db.state.tokens.push(token);
    db.commit();
    return HttpResponse.json({ ...toToken(token), token: value }, { status: 201 });
  }),

  http.delete("/api/me/tokens/:id", ({ params }) => {
    const user = sessionUser();
    if (!user) return unauthorized();
    const exists = db.state.tokens.some(
      (token) => token.userId === user.id && token.id === params.id,
    );
    if (!exists) return notFound("Token");
    db.state.tokens = db.state.tokens.filter((token) => token.id !== params.id);
    db.commit();
    return noContent();
  }),

  http.put("/api/me/password", async ({ request }) => {
    const user = sessionUser();
    if (!user) {
      return unauthorized();
    }
    const body = await readJson<Partial<Schemas["PasswordChangeRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = new Validator()
      .required("currentPassword", body.currentPassword)
      .check("newPassword", PASSWORD.test(body.newPassword ?? ""), PASSWORD_MESSAGE)
      .response();
    if (invalid) {
      return invalid;
    }
    if (body.currentPassword !== user.password) {
      return businessRule("The current password is incorrect");
    }
    user.password = body.newPassword ?? user.password;
    user.updatedAt = nowIso();
    db.commit();
    return noContent();
  }),

  http.get("/api/admin/users", ({ request }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const url = new URL(request.url);
    const query = url.searchParams.get("q")?.trim().toLowerCase() ?? "";
    const users = (currentScenario() === "empty" ? [admin] : db.state.users)
      .filter((user) =>
        [user.name, user.username, user.email].some((value) => value.toLowerCase().includes(query)),
      )
      .map(toUser);
    return HttpResponse.json(
      paginate(users, url, ["name", "username", "email", "createdAt"], {
        field: "username",
        direction: "asc",
      }),
    );
  }),

  http.post("/api/admin/users", async ({ request }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const body = await readJson<Partial<Schemas["UserCreateRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    const username = body.username?.trim().toLowerCase() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, 100)
      .check(
        "username",
        username.length >= 3 && username.length <= 50 && USERNAME.test(username),
        "may only contain letters, digits, '.', '_' and '-' (3 to 50 characters)",
      )
      .check("email", EMAIL.test(email), "must be a well-formed email address")
      .check("password", PASSWORD.test(body.password ?? ""), PASSWORD_MESSAGE)
      .required("role", body.role)
      .response();
    if (invalid) {
      return invalid;
    }
    if (db.state.users.some((user) => user.username === username)) {
      return conflict(`Username '${username}' is already taken`);
    }
    if (db.state.users.some((user) => user.email === email)) {
      return conflict(`Email '${email}' is already registered`);
    }
    const timestamp = nowIso();
    const user: StoredUser = {
      id: newId(),
      name: body.name?.trim() ?? "",
      username,
      email,
      role: body.role ?? "USER",
      enabled: true,
      password: body.password ?? "",
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    db.state.users.push(user);
    db.commit();
    return HttpResponse.json(toUser(user), {
      status: 201,
      headers: { Location: `/api/admin/users/${user.id}` },
    });
  }),

  http.get("/api/admin/users/:id", ({ params }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const user = findUser(params.id);
    return user ? HttpResponse.json(toUser(user)) : notFound("User");
  }),

  http.put("/api/admin/users/:id", async ({ params, request }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const user = findUser(params.id);
    if (!user) {
      return notFound("User");
    }
    const body = await readJson<Partial<Schemas["UserUpdateRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    const email = body.email?.trim().toLowerCase() ?? "";
    const invalid = new Validator()
      .required("name", body.name)
      .maxLength("name", body.name, 100)
      .check("email", EMAIL.test(email), "must be a well-formed email address")
      .required("role", body.role)
      .response();
    if (invalid) {
      return invalid;
    }
    if (db.state.users.some((other) => other.id !== user.id && other.email === email)) {
      return conflict(`Email '${email}' is already registered`);
    }
    const enabled = body.enabled ?? false;
    if (user.id === admin.id && !enabled) {
      return businessRule("You cannot disable your own account");
    }
    if (user.id === admin.id && body.role !== "ADMIN") {
      return businessRule("You cannot remove your own administrator access");
    }
    user.name = body.name?.trim() ?? user.name;
    user.email = email;
    user.role = body.role ?? user.role;
    user.enabled = enabled;
    user.updatedAt = nowIso();
    db.commit();
    return HttpResponse.json(toUser(user));
  }),

  http.delete("/api/admin/users/:id", ({ params }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const user = findUser(params.id);
    if (!user) {
      return notFound("User");
    }
    if (user.id === admin.id) {
      return businessRule("You cannot delete your own account");
    }
    if (user.role === "ADMIN" && user.enabled && activeAdmins().length <= 1) {
      return businessRule("At least one active administrator is required");
    }
    db.state.users = db.state.users.filter((candidate) => candidate !== user);
    db.state.projects = db.state.projects.filter((project) => project.ownerId !== user.id);
    db.commit();
    return noContent();
  }),

  http.put("/api/admin/users/:id/password", async ({ params, request }) => {
    const admin = administrator();
    if (admin instanceof Response) {
      return admin;
    }
    const user = findUser(params.id);
    if (!user) {
      return notFound("User");
    }
    const body = await readJson<Partial<Schemas["PasswordResetRequest"]>>(request);
    if (body instanceof Response) {
      return body;
    }
    const invalid = new Validator()
      .check("newPassword", PASSWORD.test(body.newPassword ?? ""), PASSWORD_MESSAGE)
      .response();
    if (invalid) {
      return invalid;
    }
    user.password = body.newPassword ?? user.password;
    user.updatedAt = nowIso();
    db.commit();
    return noContent();
  }),
];
