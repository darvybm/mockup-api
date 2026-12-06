import { fakerES_MX as faker } from "@faker-js/faker";

import { pokedexResponses } from "./pokedex";

import type {
  Endpoint,
  EndpointResponse,
  HttpMethod,
  MockState,
  StoredProject,
  StoredUser,
} from "./types";

/** A fixed seed keeps the sample data identical on every reset, so designs stay stable. */
const SEED = 2026;

/** A date this many days from now (negative: in the past). */
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export const DEV_ADMIN = { username: "admin", password: "admin123" } as const;

const DEFAULT_SETTINGS: StoredProject["settings"] = {
  paginationStyle: "PAGE",
  responseEnvelope: "NONE",
  namingConvention: "CAMEL_CASE",
  errorFormat: "PROBLEM_DETAILS",
  corsEnabled: true,
  allowedOrigins: [],
  defaultDelayMs: 0,
};

const NO_AUTH: StoredProject["auth"] = {
  type: "NONE",
  apiKeyHeader: null,
  apiKeyConfigured: false,
  jwtSecretConfigured: false,
  basicUsername: null,
  basicPasswordConfigured: false,
};

export function createSeed(): MockState {
  faker.seed(SEED);
  const now = Date.now();
  const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

  const admin: StoredUser = {
    id: faker.string.uuid(),
    name: "Administrador",
    username: DEV_ADMIN.username,
    email: "admin@example.com",
    role: "ADMIN",
    enabled: true,
    password: DEV_ADMIN.password,
    createdAt: daysAgo(120),
    updatedAt: daysAgo(120),
  };

  const users: StoredUser[] = [admin];
  for (let index = 0; index < 11; index += 1) {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const username = faker.internet
      .username({ firstName, lastName })
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, "");
    const created = faker.number.int({ min: 5, max: 110 });
    users.push({
      id: faker.string.uuid(),
      name: `${firstName} ${lastName}`,
      username,
      email: faker.internet.email({ firstName, lastName, provider: "example.com" }).toLowerCase(),
      role: index < 2 ? "ADMIN" : "USER",
      enabled: index !== 4 && index !== 9,
      password: "password1",
      createdAt: daysAgo(created),
      updatedAt: daysAgo(faker.number.int({ min: 0, max: created })),
    });
  }

  const projects: StoredProject[] = [];
  const endpoints: Endpoint[] = [];

  const addProject = (
    name: string,
    description: string | null,
    routes: Array<[HttpMethod, string, string]>,
    overrides: Partial<StoredProject> = {},
  ) => {
    const created = faker.number.int({ min: 10, max: 90 });
    const project: StoredProject = {
      id: faker.string.uuid(),
      ownerId: admin.id,
      name,
      description,
      publicId: faker.string.alphanumeric({ length: 8, casing: "lower" }),
      settings: { ...DEFAULT_SETTINGS },
      auth: { ...NO_AUTH },
      color: null,
      icon: null,
      endpointCount: routes.length,
      createdAt: daysAgo(created),
      updatedAt: daysAgo(faker.number.int({ min: 0, max: created })),
      ...overrides,
    };
    projects.push(project);
    for (const [method, pathTemplate, endpointName] of routes) {
      endpoints.push(createEndpoint(project, method, pathTemplate, endpointName, daysAgo));
    }
  };

  addProject("Bookstore", "Catálogo de libros y autores para la app de la librería.", [
    ["GET", "/books", "Listar libros"],
    ["GET", "/books/{id}", "Obtener un libro"],
    ["POST", "/books", "Crear un libro"],
    ["PUT", "/books/{id}", "Actualizar un libro"],
    ["DELETE", "/books/{id}", "Eliminar un libro"],
    ["GET", "/authors", "Listar autores"],
    ["POST", "/auth/login", "Iniciar sesión"],
  ]);
  addProject(
    "Fitness Tracker",
    "Registro de entrenamientos protegido con una API key.",
    [
      ["GET", "/workouts", "Listar entrenamientos"],
      ["POST", "/workouts", "Registrar entrenamiento"],
      ["GET", "/stats/weekly", "Resumen semanal"],
    ],
    {
      auth: { ...NO_AUTH, type: "API_KEY", apiKeyHeader: "X-API-Key", apiKeyConfigured: true },
    },
  );
  addProject("Pagos LatAm", "Pasarela de pagos con tarjetas y transferencias.", [
    ["POST", "/payments", "Crear pago"],
    ["GET", "/payments/{paymentId}", "Consultar pago"],
    ["POST", "/payments/{paymentId}/refund", "Reembolsar pago"],
    ["GET", "/merchants/{merchantId}/balance", "Saldo del comercio"],
  ]);
  addProject("Clínica Salud+", null, [
    ["GET", "/patients", "Listar pacientes"],
    ["GET", "/appointments", "Listar citas"],
    ["PATCH", "/appointments/{id}", "Reprogramar cita"],
  ]);
  addProject("Logística Express", "Seguimiento de envíos y repartidores en tiempo real.", [
    ["GET", "/shipments/{trackingCode}", "Rastrear envío"],
    ["POST", "/shipments", "Crear envío"],
  ]);
  addProject("Blog Editorial", "API de contenidos para el blog corporativo.", []);
  addProject("Pokédex", "Especies, tipos, movimientos y evoluciones para una app de Pokédex.", [
    ["GET", "/pokemon", "Listar pokémon"],
    ["GET", "/pokemon/{id}", "Obtener un pokémon"],
    ["GET", "/pokemon/{id}/evolutions", "Cadena evolutiva"],
    ["GET", "/types", "Listar tipos"],
    ["GET", "/moves", "Listar movimientos"],
    ["POST", "/teams", "Crear equipo"],
    ["PATCH", "/teams/{id}", "Actualizar equipo"],
  ]);

  // Folder icon and color picked for each sample project (the mock stores them; see types.ts).
  const appearance: Record<string, Pick<StoredProject, "icon" | "color">> = {
    Bookstore: { icon: "education", color: "AMBER" },
    "Fitness Tracker": { icon: "fitness", color: "PURPLE" },
    "Pagos LatAm": { icon: "payments", color: "BLUE" },
    "Clínica Salud+": { icon: "health", color: "GREEN" },
    "Logística Express": { icon: "logistics", color: "ORANGE" },
    Pokédex: { icon: "games", color: "RED" },
  };
  for (const project of projects) {
    Object.assign(project, appearance[project.name]);
  }

  // The Pokédex gets hand-written responses: rules, headers, latency and failures.
  const pokedex = projects.find((project) => project.name === "Pokédex");
  for (const endpoint of endpoints) {
    if (endpoint.projectId !== pokedex?.id) continue;
    endpoint.responses =
      pokedexResponses(endpoint.method, endpoint.pathTemplate) ?? endpoint.responses;
    endpoint.enabled = true;
  }

  // A few endpoint states, so the list shows them: one off, one expired, one expiring soon.
  const route = (projectName: string, method: HttpMethod, path: string) => {
    const project = projects.find((candidate) => candidate.name === projectName);
    return endpoints.find(
      (endpoint) =>
        endpoint.projectId === project?.id &&
        endpoint.method === method &&
        endpoint.pathTemplate === path,
    );
  };
  const moves = route("Pokédex", "GET", "/moves");
  if (moves) moves.enabled = false;
  const teams = route("Pokédex", "PATCH", "/teams/{id}");
  if (teams) teams.expiresAt = inDays(5);
  const evolutions = route("Pokédex", "GET", "/pokemon/{id}/evolutions");
  if (evolutions) evolutions.expiresAt = inDays(-2);

  return { users, projects, endpoints, sessionUserId: null };
}

function createEndpoint(
  project: StoredProject,
  method: HttpMethod,
  pathTemplate: string,
  name: string,
  daysAgo: (days: number) => string,
): Endpoint {
  const created = faker.number.int({ min: 1, max: 60 });
  const responses: EndpointResponse[] = [
    response("Éxito", true, method === "POST" ? 201 : method === "DELETE" ? 204 : 200, method),
  ];
  const param = /\{([A-Za-z][A-Za-z0-9_]*)\}/.exec(pathTemplate)?.[1];
  if (param) {
    // Conditional responses always carry a rule, as the server requires.
    responses.push({
      ...response("No encontrado", false, 404, method, 10),
      rules: [
        {
          id: faker.string.uuid(),
          source: "PATH_PARAM",
          key: param,
          operator: "EQUALS",
          value: "999",
        },
      ],
    });
  }
  if (pathTemplate === "/auth/login") {
    responses.push({
      ...response("Credenciales incorrectas", false, 401, method, 20),
      rules: [
        {
          id: faker.string.uuid(),
          source: "BODY",
          key: "$.password",
          operator: "EQUALS",
          value: "wrong",
        },
      ],
    });
  }
  return {
    id: faker.string.uuid(),
    projectId: project.id,
    name,
    description: faker.datatype.boolean(0.4) ? faker.lorem.sentence() : null,
    method,
    pathTemplate,
    enabled: faker.datatype.boolean(0.9),
    expiresAt: null,
    authMode: "INHERIT",
    responses,
    createdAt: daysAgo(created),
    updatedAt: daysAgo(faker.number.int({ min: 0, max: created })),
  };
}

function response(
  name: string,
  defaultResponse: boolean,
  statusCode: number,
  method: HttpMethod,
  priority = 0,
): EndpointResponse {
  const body =
    statusCode === 204
      ? null
      : statusCode >= 400
        ? JSON.stringify({ error: name }, null, 2)
        : JSON.stringify(
            method === "GET"
              ? { id: 42, title: "El nombre del viento", price: 18.5 }
              : { id: faker.number.int({ min: 100, max: 999 }), status: "created" },
            null,
            2,
          );
  return {
    id: faker.string.uuid(),
    name,
    defaultResponse,
    priority,
    matchMode: "ALL",
    statusCode,
    contentType: "application/json",
    headers: {},
    body,
    templated: false,
    delayMinMs: 0,
    delayMaxMs: 0,
    failureRate: 0,
    failureStatusCode: 500,
    rules: [],
  };
}
