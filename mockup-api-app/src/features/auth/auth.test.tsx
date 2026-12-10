import { screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { renderApp } from "@/test/render";
import { problem, server } from "@/test/server";

const user = {
  id: "8b1f1c4e-2f4a-4a51-9a63-1d4b3c2e7f10",
  name: "Ana Torres",
  username: "ana",
  email: "ana@example.com",
  role: "USER",
  enabled: true,
};

const anonymous = () => problem(401, "unauthorized", { title: "Unauthorized" });

/** The first render loads the lazy routes cold, which takes a few seconds on a busy machine. */
const COLD = { timeout: 15_000 };

describe("protected routes", COLD, () => {
  it("send anonymous visitors to sign in, remembering where they were going", async () => {
    server.use(http.get("*/api/me", anonymous));

    const { router } = renderApp("/app/projects?page=2");

    expect(await screen.findByRole("heading", { name: "Inicia sesión" }, COLD)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.search).toBe(
      `?next=${encodeURIComponent("/app/projects?page=2")}`,
    );
  });

  it("render the page when there is a session", async () => {
    server.use(http.get("*/api/me", () => HttpResponse.json(user)));

    renderApp("/app/projects");

    expect(await screen.findByRole("heading", { name: "Proyectos" }, COLD)).toBeInTheDocument();
    // The signed-in user shows in the account menu of the sidebar.
    expect(screen.getAllByText("Ana Torres").length).toBeGreaterThan(0);
    expect(screen.getAllByText("@ana").length).toBeGreaterThan(0);
  });
});

describe("login page", () => {
  it("validates the form before calling the server", async () => {
    let calls = 0;
    server.use(
      http.get("*/api/me", anonymous),
      http.post("*/api/auth/login", () => {
        calls += 1;
        return HttpResponse.json(user);
      }),
    );
    const { user: actor } = renderApp("/login");

    await actor.click(await screen.findByRole("button", { name: "Iniciar sesión" }));

    expect(await screen.findAllByText("Este campo es obligatorio.")).toHaveLength(2);
    expect(screen.getByLabelText("Usuario")).toHaveAttribute("aria-invalid", "true");
    expect(calls).toBe(0);
  });

  it("explains wrong credentials and clears the password", async () => {
    server.use(
      http.get("*/api/me", anonymous),
      http.post("*/api/auth/login", () =>
        problem(401, "invalid-credentials", { title: "Invalid credentials" }),
      ),
    );
    const { user: actor } = renderApp("/login");

    await actor.type(await screen.findByLabelText("Usuario"), "ana");
    await actor.type(screen.getByLabelText("Contraseña"), "wrong-password");
    await actor.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Usuario o contraseña incorrectos.");
    expect(screen.getByLabelText("Contraseña")).toHaveValue("");
  });

  it("signs in and continues to the page the user asked for", async () => {
    let body: unknown;
    server.use(
      http.get("*/api/me", anonymous),
      http.post("*/api/auth/login", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(user);
      }),
    );
    const { user: actor, router } = renderApp(`/login?next=${encodeURIComponent("/app/projects")}`);

    await actor.type(await screen.findByLabelText("Usuario"), "  ana ");
    await actor.type(screen.getByLabelText("Contraseña"), "correct-password");
    await actor.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    expect(await screen.findByRole("heading", { name: "Proyectos" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/app/projects");
    expect(body).toEqual({ username: "ana", password: "correct-password", rememberMe: false });
  });

  it("asks to keep the session when the box is ticked", async () => {
    let body: unknown;
    server.use(
      http.get("*/api/me", anonymous),
      http.post("*/api/auth/login", async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(user);
      }),
    );
    const { user: actor } = renderApp("/login");

    await actor.type(await screen.findByLabelText("Usuario"), "ana");
    await actor.type(screen.getByLabelText("Contraseña"), "correct-password");
    await actor.click(screen.getByRole("checkbox", { name: /Mantener la sesión iniciada/ }));
    await actor.click(screen.getByRole("button", { name: "Iniciar sesión" }));

    await waitFor(() =>
      expect(body).toEqual({ username: "ana", password: "correct-password", rememberMe: true }),
    );
  });

  it("ignores redirect targets outside the console", async () => {
    server.use(http.get("*/api/me", () => HttpResponse.json(user)));

    const { router } = renderApp(`/login?next=${encodeURIComponent("https://evil.example")}`);

    await waitFor(() => expect(router.state.location.pathname).toBe("/app/projects"));
  });

  it("signs out and returns to the login page", async () => {
    let signedIn = true;
    server.use(
      http.get("*/api/me", () => (signedIn ? HttpResponse.json(user) : anonymous())),
      http.post("*/api/auth/logout", () => {
        signedIn = false;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user: actor, router } = renderApp("/app/projects");

    await actor.click(await screen.findByRole("button", { name: /Ana Torres/ }));
    await actor.click(await screen.findByRole("menuitem", { name: "Cerrar sesión" }));

    expect(await screen.findByRole("heading", { name: "Inicia sesión" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    expect(signedIn).toBe(false);
  });
});
