import { fakerES_MX as faker } from "@faker-js/faker";

import { newField } from "@/features/resources/resource-fields";

import { pokedexResponses } from "./pokedex";
import { generateRecords } from "./resource-data";

import type {
  Endpoint,
  EndpointResponse,
  HttpMethod,
  MockState,
  StoredProject,
  StoredResource,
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

/** A resource field: name, type and how values are made; the rest from the defaults. */
const field = (
  name: string,
  type: StoredResource["fields"][number]["type"],
  generator: string | null = null,
  extra: Partial<StoredResource["fields"][number]> = {},
) => newField({ name, type, generator, ...extra });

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

  const resources: StoredResource[] = [];
  const addResource = (
    projectName: string,
    name: string,
    basePath: string,
    fields: StoredResource["fields"],
    count: number,
    operations: StoredResource["operations"] = [
      "LIST",
      "GET",
      "CREATE",
      "REPLACE",
      "UPDATE",
      "DELETE",
    ],
  ) => {
    const project = projects.find((candidate) => candidate.name === projectName);
    if (!project) return;
    // Each resource draws from its own seed: its id and dates do not shift when another one changes.
    faker.seed([SEED, resources.length]);
    const id = faker.string.uuid();
    const created = faker.number.int({ min: 3, max: 40 });
    const updated = faker.number.int({ min: 0, max: created });
    // Fields that point to another resource take ids of its records.
    const records = generateRecords(fields, count, (path) => {
      const target = resources.find(
        (candidate) => candidate.projectId === project.id && candidate.basePath === path,
      );
      return target ? target.records.map((record) => record[target.idField]) : [];
    });
    resources.push({
      id,
      projectId: project.id,
      name,
      basePath,
      idField: "id",
      fields,
      operations,
      defaultPageSize: 20,
      maxPageSize: 100,
      delayMs: null,
      icon: null,
      recordCount: records.length,
      records,
      createdAt: daysAgo(created),
      updatedAt: daysAgo(updated),
    });
  };

  addResource(
    "Pokédex",
    "Entrenadores",
    "/trainers",
    [
      field("id", "INTEGER"),
      field("name", "STRING", "person.fullName"),
      field("email", "STRING", "internet.email", { required: false, unique: true }),
      field("hometown", "STRING", "location.city"),
      field("badges", "INTEGER", "number.int", { args: [0, 8] }),
      field("avatar", "STRING", "image.avatar", { required: false }),
      field("champion", "BOOLEAN", "datatype.boolean", { args: [0.1] }),
      field("createdAt", "DATE", "date.past", { args: [2] }),
    ],
    1500,
  );
  addResource(
    "Pokédex",
    "Objetos",
    "/items",
    [
      field("id", "INTEGER"),
      field("name", "STRING", "commerce.productName"),
      field("description", "STRING", "lorem.sentence", { args: [8] }),
      field("price", "NUMBER", "commerce.price", { args: [10, 500, 0] }),
      field("category", "STRING", "oneOf", { args: ["curación", "captura", "batalla"] }),
    ],
    120,
    ["LIST", "GET"],
  );
  addResource(
    "Pokédex",
    "Capturas",
    "/captures",
    [
      field("id", "UUID"),
      field("trainerId", "INTEGER", null, { references: "/trainers" }),
      field("itemId", "INTEGER", null, { required: false, references: "/items" }),
      field("nickname", "STRING", "internet.username", { required: false }),
      field("element", "STRING", "oneOf", { args: ["fuego", "agua", "planta", "eléctrico"] }),
      field("level", "INTEGER", "number.int", { args: [1, 100] }),
      field("place", "OBJECT", null, {
        fields: [
          field("zone", "STRING", "oneOf", { args: ["bosque", "cueva", "lago", "ciudad"] }),
          field("city", "STRING", "location.city"),
        ],
      }),
      field("moves", "ARRAY", null, { args: [1, 4], items: field("", "STRING", "word.verb") }),
      field("caughtAt", "DATE", "date.recent", { args: [180] }),
    ],
    2000,
  );
  // A wide resource, to see how the data table behaves with many columns.
  addResource(
    "Pokédex",
    "Pokémon",
    "/pokemon",
    [
      field("id", "INTEGER"),
      field("name", "STRING", "word.noun"),
      field("nationalNumber", "INTEGER", "number.int", { args: [1, 1025] }),
      field("category", "STRING", "word.adjective"),
      field("primaryType", "STRING", "oneOf", {
        args: ["fuego", "agua", "planta", "eléctrico", "roca", "psíquico", "hada", "dragón"],
      }),
      field("secondaryType", "STRING", "oneOf", {
        args: ["fuego", "agua", "planta", "eléctrico", "roca", "psíquico", "hada", "dragón"],
        required: false,
      }),
      field("generation", "INTEGER", "number.int", { args: [1, 9] }),
      field("region", "STRING", "oneOf", {
        args: ["Kanto", "Johto", "Hoenn", "Sinnoh", "Unova", "Kalos", "Alola", "Galar", "Paldea"],
      }),
      field("height", "NUMBER", "number.float", { args: [0.1, 14.5, 1] }),
      field("weight", "NUMBER", "number.float", { args: [0.1, 999.9, 1] }),
      field("hp", "INTEGER", "number.int", { args: [5, 255] }),
      field("attack", "INTEGER", "number.int", { args: [5, 190] }),
      field("defense", "INTEGER", "number.int", { args: [5, 230] }),
      field("specialAttack", "INTEGER", "number.int", { args: [10, 194] }),
      field("specialDefense", "INTEGER", "number.int", { args: [20, 230] }),
      field("speed", "INTEGER", "number.int", { args: [5, 200] }),
      field("baseExperience", "INTEGER", "number.int", { args: [36, 608] }),
      field("captureRate", "INTEGER", "number.int", { args: [3, 255] }),
      field("baseHappiness", "INTEGER", "number.int", { args: [0, 140] }),
      field("growthRate", "STRING", "oneOf", { args: ["lento", "medio", "rápido", "errático"] }),
      field("eggGroups", "ARRAY", null, { args: [1, 2], items: field("", "STRING", "word.noun") }),
      field("abilities", "ARRAY", null, {
        args: [1, 3],
        items: field("", "STRING", "word.adjective"),
      }),
      field("hiddenAbility", "STRING", "word.adjective", { required: false }),
      field("legendary", "BOOLEAN", "datatype.boolean", { args: [0.05] }),
      field("mythical", "BOOLEAN", "datatype.boolean", { args: [0.03] }),
      field("shinyAvailable", "BOOLEAN", "datatype.boolean"),
      field("color", "STRING", "color.human"),
      field("shape", "STRING", "oneOf", {
        args: ["cuadrúpedo", "bípedo", "alado", "serpentino", "pez"],
      }),
      field("habitat", "STRING", "oneOf", {
        args: ["bosque", "cueva", "montaña", "mar", "pradera", "ciudad", "lago"],
      }),
      field("genderRatio", "NUMBER", "number.float", { args: [0, 1, 2], required: false }),
      field("evolutionStage", "INTEGER", "number.int", { args: [1, 3] }),
      field("discoveredById", "INTEGER", null, { required: false, references: "/trainers" }),
      field("description", "STRING", "lorem.sentence", { args: [10] }),
      field("sprite", "STRING", "image.url"),
      field("cry", "STRING", "internet.url", { required: false }),
      field("pokedexEntry", "OBJECT", null, {
        fields: [
          field("version", "STRING", "oneOf", {
            args: ["Rojo", "Oro", "Rubí", "Diamante", "Escarlata"],
          }),
          field("text", "STRING", "lorem.sentence", { args: [12] }),
        ],
      }),
      field("moves", "ARRAY", null, { args: [2, 6], items: field("", "STRING", "word.verb") }),
      field("weaknesses", "ARRAY", null, {
        args: [1, 3],
        items: field("", "STRING", "oneOf", {
          args: ["fuego", "agua", "planta", "eléctrico", "roca", "psíquico", "hada", "dragón"],
        }),
      }),
      field("rarity", "STRING", "oneOf", {
        args: ["común", "poco común", "raro", "épico", "legendario"],
      }),
      field("code", "STRING", "string.alphanumeric", { args: [8] }),
      field("price", "NUMBER", "commerce.price", { args: [100, 5000, 0] }),
      field("popularity", "INTEGER", "number.int", { args: [0, 100] }),
      field("active", "BOOLEAN", "datatype.boolean", { args: [0.9] }),
      field("introducedAt", "DATE", "date.past", { args: [30] }),
      field("updatedAt", "DATE", "date.recent", { args: [60] }),
    ],
    300,
  );
  addResource(
    "Bookstore",
    "Reseñas",
    "/reviews",
    [
      field("id", "UUID"),
      field("title", "STRING", "lorem.sentence", { args: [5] }),
      field("body", "STRING", "lorem.paragraph", { args: [2] }),
      field("rating", "INTEGER", "number.int", { args: [1, 5] }),
      field("verified", "BOOLEAN", "fixed", { value: true }),
      field("createdAt", "DATE", "date.recent", { args: [90] }),
    ],
    400,
  );
  addResource(
    "Bookstore",
    "Libros",
    "/books",
    [
      field("id", "INTEGER"),
      field("title", "STRING", "book.title"),
      field("author", "STRING", "book.author"),
      field("publisher", "STRING", "book.publisher"),
      field("genre", "STRING", "book.genre"),
      field("isbn", "STRING", "commerce.isbn", { unique: true }),
      field("price", "NUMBER", "commerce.price", { args: [8, 90, 2] }),
      field("pages", "INTEGER", "number.int", { args: [80, 900] }),
      field("stock", "INTEGER", "number.int", { args: [0, 60] }),
      field("format", "STRING", "oneOf", { args: ["tapa dura", "rústica", "ebook", "audiolibro"] }),
      field("tags", "ARRAY", null, { args: [1, 3], items: field("", "STRING", "word.adjective") }),
      field("publishedAt", "DATE", "date.past", { args: [30] }),
    ],
    1200,
  );
  addResource(
    "Bookstore",
    "Clientes",
    "/customers",
    [
      field("id", "UUID"),
      field("firstName", "STRING", "person.firstName"),
      field("lastName", "STRING", "person.lastName"),
      field("email", "STRING", "internet.email", { unique: true }),
      field("username", "STRING", "internet.username"),
      field("phone", "STRING", "phone.number", { required: false }),
      field("birthDate", "DATE", "date.birthdate", { required: false }),
      field("jobTitle", "STRING", "person.jobTitle", { required: false }),
      field("company", "STRING", "company.name", { required: false }),
      field("street", "STRING", "location.streetAddress"),
      field("city", "STRING", "location.city"),
      field("state", "STRING", "location.state"),
      field("zipCode", "STRING", "location.zipCode"),
      field("country", "STRING", "location.country"),
      field("latitude", "NUMBER", "location.latitude"),
      field("longitude", "NUMBER", "location.longitude"),
      field("favoriteGenre", "STRING", "book.genre", { required: false }),
      field("lastBookId", "INTEGER", null, { required: false, references: "/books" }),
      field("plan", "STRING", "oneOf", { args: ["gratis", "lector", "premium"] }),
      field("points", "INTEGER", "number.int", { args: [0, 5000] }),
      field("totalSpent", "NUMBER", "finance.amount", { required: false }),
      field("newsletter", "BOOLEAN", "datatype.boolean"),
      field("avatar", "STRING", "image.avatar", { required: false }),
      field("website", "STRING", "internet.url", { required: false }),
      field("notes", "STRING", "lorem.sentence", { required: false }),
      field("registeredAt", "DATE", "date.past", { args: [5] }),
    ],
    2500,
  );

  // Icon picked for some sample resources; the rest keep the database.
  const resourceAppearance: Record<string, Pick<StoredResource, "icon">> = {
    Entrenadores: { icon: "people" },
    Objetos: { icon: "cart" },
    Capturas: { icon: "games" },
    Reseñas: { icon: "chat" },
    Libros: { icon: "education" },
    Clientes: { icon: "people" },
    Pokémon: { icon: "games" },
  };
  for (const resource of resources) {
    Object.assign(resource, resourceAppearance[resource.name]);
  }

  return { users, projects, endpoints, resources, sessionUserId: null };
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
