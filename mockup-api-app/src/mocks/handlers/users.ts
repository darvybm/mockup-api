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
import type { StoredUser } from "../types";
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

export const userHandlers = [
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
