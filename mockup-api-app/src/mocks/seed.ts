import { fakerES_MX as faker } from "@faker-js/faker";

import { newField } from "@/features/resources/resource-fields";
import { NO_CHAOS } from "@/features/streams/stream-chaos";
import { DEFAULT_EMITTER, type StreamEmitter } from "@/features/streams/stream-emitter";
import { defaultRhythm } from "@/features/streams/stream-rhythm";
import { state, STREAM_TEMPLATES, streamField } from "@/features/streams/stream-templates";

import { pokedexResponses } from "./pokedex";
import { generateRecords } from "./resource-data";
import { webhookSeed } from "./webhook-seed";

import type {
  Endpoint,
  EndpointResponse,
  HttpMethod,
  MockState,
  StoredProject,
  StoredResource,
  StoredStream,
  StoredUser,
} from "./types";

/** A fixed seed keeps the sample data identical on every reset, so designs stay stable. */
const SEED = 2026;

/** Values a stream's chart starts with. */
const STREAM_POINTS = 40;

/** The shape of a sample series: a slow wave or a random walk, noise and the odd spike. */
interface Signal {
  base: number;
  swing: number;
  noise: number;
  walk?: boolean;
  spikeEvery?: number;
  spike?: number;
  integer?: boolean;
}

/** A sample series drawn from the current faker seed. */
function seriesOf(signal: Signal, length: number): number[] {
  let level = signal.base;
  return Array.from({ length }, (_, index) => {
    level = signal.walk
      ? level + faker.number.float({ min: -signal.swing, max: signal.swing })
      : signal.base + signal.swing * Math.sin(index / 6);
    const spike = signal.spikeEvery && index % signal.spikeEvery === signal.spikeEvery - 3;
    const value =
      level +
      faker.number.float({ min: -signal.noise, max: signal.noise }) +
      (spike ? (signal.spike ?? 0) : 0);
    return signal.integer ? Math.max(0, Math.round(value)) : Math.round(value * 100) / 100;
  });
}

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
  autoSnapshots: true,
  autoSnapshotsKeep: 10,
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

/** A notice trigger: on entering a state unless the patch says otherwise. */
const on = (patch: Partial<StoredStream["notices"][number]["trigger"]>) => ({
  kind: "ENTER" as const,
  states: [],
  condition: null,
  everySeconds: 60,
  ...patch,
});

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
  addProject(
    "Ciudad Conectada",
    "Sensores, medidores y transporte de una ciudad inteligente, en tiempo real.",
    [
      ["GET", "/stations", "Listar estaciones de bici"],
      ["GET", "/stations/{id}", "Obtener una estación"],
      ["GET", "/incidents", "Listar incidentes"],
      ["POST", "/incidents", "Reportar incidente"],
      ["PATCH", "/incidents/{id}", "Actualizar incidente"],
      ["GET", "/trips", "Listar viajes"],
    ],
  );

  // Folder icon and color picked for each sample project (the mock stores them; see types.ts).
  const appearance: Record<string, Pick<StoredProject, "icon" | "color">> = {
    Bookstore: { icon: "education", color: "AMBER" },
    "Fitness Tracker": { icon: "fitness", color: "PURPLE" },
    "Pagos LatAm": { icon: "payments", color: "BLUE" },
    "Clínica Salud+": { icon: "health", color: "GREEN" },
    "Logística Express": { icon: "logistics", color: "ORANGE" },
    Pokédex: { icon: "games", color: "RED" },
    "Ciudad Conectada": { icon: "city", color: "TEAL" },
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

  // The smart city: bike stations, the trips between them and the incidents people report.
  const DISTRICTS = ["Centro", "Norte", "Sur", "Poniente", "Oriente"];
  addResource(
    "Ciudad Conectada",
    "Estaciones",
    "/stations",
    [
      field("id", "INTEGER"),
      field("name", "STRING", "location.streetAddress"),
      field("district", "STRING", "oneOf", { args: DISTRICTS }),
      field("capacity", "INTEGER", "number.int", { args: [12, 40] }),
      field("lat", "NUMBER", "location.latitude", { args: [19.3, 19.5, 5] }),
      field("lng", "NUMBER", "location.longitude", { args: [-99.2, -99, 5] }),
      field("active", "BOOLEAN", "datatype.boolean", { args: [0.95] }),
    ],
    45,
  );
  addResource(
    "Ciudad Conectada",
    "Viajes",
    "/trips",
    [
      field("id", "UUID"),
      field("fromStationId", "INTEGER", null, { references: "/stations" }),
      field("toStationId", "INTEGER", null, { references: "/stations" }),
      field("minutes", "INTEGER", "number.int", { args: [3, 55] }),
      field("electric", "BOOLEAN", "datatype.boolean", { args: [0.4] }),
      field("startedAt", "DATE", "date.recent", { args: [7] }),
    ],
    1800,
  );
  addResource(
    "Ciudad Conectada",
    "Incidentes",
    "/incidents",
    [
      field("id", "UUID"),
      field("kind", "STRING", "oneOf", {
        args: ["bache", "fuga de agua", "luminaria apagada", "choque", "semáforo dañado"],
      }),
      field("district", "STRING", "oneOf", { args: DISTRICTS }),
      field("severity", "STRING", "oneOf", { args: ["baja", "media", "alta"] }),
      field("status", "STRING", "oneOf", { args: ["abierto", "en atención", "resuelto"] }),
      field("reportedBy", "STRING", "person.fullName"),
      field("reportedAt", "DATE", "date.recent", { args: [30] }),
    ],
    320,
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
    Estaciones: { icon: "cycling" },
    Viajes: { icon: "route" },
    Incidentes: { icon: "risk" },
  };
  for (const resource of resources) {
    Object.assign(resource, resourceAppearance[resource.name]);
  }

  // Live data streams: what each sends, how fast and to how many clients.
  const streams: StoredStream[] = [];
  const addStream = (
    projectName: string,
    stream: Omit<
      StoredStream,
      | "id"
      | "projectId"
      | "recent"
      | "updatedAt"
      | "rhythm"
      | "chaos"
      | "emitter"
      | "typeField"
      | "fieldStates"
      | "notices"
      | "eventName"
      | "noticeSamples"
      | "replay"
      | "playback"
      | "run"
      | "controlKey"
      | "seed"
    > & {
      emitter?: StreamEmitter;
      typeField?: string;
      fieldStates?: StoredStream["fieldStates"];
      notices?: StoredStream["notices"];
      eventName?: string;
      noticeSamples?: StoredStream["noticeSamples"];
    },
    signal: Signal,
    rhythm: Partial<StoredStream["rhythm"]> = {},
    chaos: Partial<StoredStream["chaos"]> = {},
  ) => {
    const project = projects.find((candidate) => candidate.name === projectName);
    if (!project) return;
    faker.seed([SEED, 500 + streams.length]);
    streams.push({
      ...stream,
      id: faker.string.uuid(),
      projectId: project.id,
      recent: seriesOf(signal, STREAM_POINTS),
      rhythm: { ...defaultRhythm(stream.eventsPerMinute), ...rhythm },
      typeField: stream.typeField ?? "type",
      fieldStates: stream.fieldStates ?? {},
      notices: stream.notices ?? [],
      eventName: stream.eventName ?? "update",
      noticeSamples: stream.noticeSamples ?? {},
      replay: null,
      run: null,
      seed: null,
      playback: null,
      controlKey: `ck_${faker.string.alphanumeric(24)}`,
      // The source of the template its fields come from.
      emitter:
        stream.emitter ??
        Object.values(STREAM_TEMPLATES).find((template) => template.fields === stream.fields)
          ?.emitter ??
        DEFAULT_EMITTER,
      chaos: { ...NO_CHAOS, ...chaos },
      updatedAt: daysAgo(faker.number.int({ min: 0, max: 12 })),
    });
  };
  const fields = {
    source: "FIELDS",
    resourcePath: null,
    resourceMode: null,
  } as const;

  addStream(
    "Pokédex",
    {
      ...fields,
      name: "Sensores de humedad",
      fields: STREAM_TEMPLATES.SENSORS.fields,
      unit: "%",
      eventsToday: 412830,
      sample: {
        sensorId: "hum-07",
        zone: "Invernadero 2",
        humidity: 63.4,
        temperature: 22.1,
        battery: 87,
      },
      icon: "water",
      path: "/humedad",
      channel: "SSE",
      status: "RUNNING",
      eventsPerMinute: 480,
      entityCount: 20,
      clients: 3,
      chartField: "humidity",
    },
    { base: 62, swing: 6, noise: 1.2, spikeEvery: 17, spike: 9 },
  );
  addStream(
    "Pokédex",
    {
      ...fields,
      name: "Bolsa de valores",
      fields: STREAM_TEMPLATES.STOCKS.fields,
      unit: "USD",
      eventsToday: 98214,
      sample: { ticker: "ACME", price: 184.22, change: 0.42, volume: 1200, feedId: "feed-01" },
      icon: "trading",
      path: "/bolsa",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 120,
      entityCount: 2,
      clients: 1,
      chartField: "price",
    },
    { base: 184, swing: 3, noise: 1.6, walk: true },
    { mode: "DAILY", peakHour: 10, peakFactor: 4 },
  );
  addStream(
    "Pokédex",
    {
      name: "Capturas en vivo",
      fields: [],
      unit: null,
      eventsToday: 3906,
      sample: { op: "created", id: 2001, trainerId: 412, pokemonId: 25 },
      icon: "games",
      path: "/capturas",
      channel: "SSE",
      status: "RUNNING",
      source: "RESOURCE",
      resourcePath: "/captures",
      resourceMode: "CHANGES",
      eventsPerMinute: 6,
      entityCount: 1,
      clients: 2,
      chartField: null,
    },
    { base: 6, swing: 2, noise: 2, integer: true },
    { mode: "RANDOM", minPerMinute: 2, maxPerMinute: 12 },
  );
  addStream(
    "Pokédex",
    {
      ...fields,
      name: "Transacciones bancarias",
      fields: STREAM_TEMPLATES.TRANSACTIONS.fields,
      unit: "MXN",
      eventsToday: 254100,
      sample: {
        id: "tx-8241",
        terminalId: "pos-03",
        city: "Monterrey",
        accountId: "102938",
        type: "transferencia",
        amount: 850.5,
        currency: "MXN",
        status: "aprobada",
      },
      icon: "bank",
      path: "/transacciones",
      channel: "SSE",
      status: "PAUSED",
      eventsPerMinute: 1200,
      entityCount: 12,
      clients: 0,
      chartField: "amount",
    },
    { base: 850, swing: 300, noise: 220, spikeEvery: 11, spike: 2400 },
    { mode: "BURSTS", burstEverySeconds: 90, burstSeconds: 15, burstPerMinute: 6000 },
    { active: ["DUPLICATES", "OUT_OF_ORDER"], duplicatePercent: 2, outOfOrderPercent: 5 },
  );
  addStream(
    "Logística Express",
    {
      ...fields,
      name: "GPS de la flota",
      fields: STREAM_TEMPLATES.GPS.fields,
      unit: "km/h",
      eventsToday: 516002,
      sample: { vehicleId: "camion-14", lat: 19.43, lng: -99.13, speed: 48, heading: 270 },
      icon: "truck",
      path: "/flota",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 600,
      entityCount: 60,
      clients: 4,
      chartField: "speed",
    },
    { base: 48, swing: 14, noise: 5 },
  );
  addStream(
    "Pagos LatAm",
    {
      ...fields,
      name: "Pagos en tiempo real",
      fields: [
        streamField.faker("paymentId", "STRING", "string.numeric", [6]),
        streamField.oneOf("method", ["tarjeta", "transferencia", "efectivo"]),
        streamField.wave("amount", [120, 40, 35]),
        streamField.fixed("currency", "USD"),
        streamField.oneOf("country", ["CO", "MX", "PE", "CL"]),
      ],
      unit: "USD",
      eventsToday: 61480,
      sample: {
        paymentId: "311804",
        method: "tarjeta",
        amount: 120,
        currency: "USD",
        country: "CO",
      },
      icon: "payments",
      path: "/pagos",
      channel: "SSE",
      status: "PAUSED",
      eventsPerMinute: 300,
      entityCount: 1,
      clients: 0,
      chartField: "amount",
    },
    { base: 120, swing: 40, noise: 35 },
    { mode: "DAILY", peakHour: 19, peakFactor: 3 },
  );

  // Ciudad Conectada shows every part of a stream: kinds of sources with traits and state,
  // each rhythm, both channels, streams of a resource, chaos, and a paused one.
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Calidad del aire",
      fields: [
        streamField.id("stationId"),
        streamField.trait("district"),
        streamField.state("pm25"),
        streamField.state("no2"),
        streamField.faker("aqi", "INTEGER", "number.int", [20, 160]),
      ],
      unit: "µg/m³",
      eventsToday: 172800,
      sample: { stationId: "aire-04", district: "Centro", pm25: 18.6, no2: 40.2, aqi: 64 },
      icon: "wind",
      path: "/aire",
      channel: "SSE",
      status: "RUNNING",
      eventsPerMinute: 120,
      entityCount: 24,
      clients: 5,
      chartField: "pm25",
      emitter: {
        enabled: true,
        name: "Estación de calidad del aire",
        icon: "wind",
        idPrefix: "aire-",
        states: [],
        seed: 0,
        // A station near a busy avenue, and one whose battery is about to run out.
        pinned: { "3": { district: "Centro", pm25: 48 }, "7": { battery: 9 } },
        traits: [
          streamField.oneOf("district", DISTRICTS),
          streamField.oneOf("model", ["AQ-3", "AQ-5 Pro"]),
          streamField.fixed("firmware", "3.4.1"),
        ],
        state: [
          state("pm25", "WAVE", [0, 300], [12, 24], 9, {
            periodMinutes: 180,
            unit: "µg/m³",
          }),
          state("no2", "DRIFT", [0, 200], [30, 50], 0.4, { unit: "ppb" }),
          state("battery", "DOWN", [0, 100], [55, 100], 0.8, { decimals: 0, unit: "%" }),
        ],
      },
    },
    { base: 18, swing: 9, noise: 2.5, spikeEvery: 23, spike: 30 },
  );
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Tráfico en avenidas",
      fields: [
        streamField.id("sensorId"),
        streamField.trait("avenue"),
        streamField.state("vehiclesPerMin", "INTEGER"),
        streamField.state("avgSpeed"),
        streamField.oneOf("direction", ["norte", "sur", "oriente", "poniente"]),
      ],
      unit: "veh/min",
      eventsToday: 2_903_114,
      sample: {
        sensorId: "via-31",
        avenue: "Insurgentes",
        vehiclesPerMin: 36,
        avgSpeed: 41.5,
        direction: "sur",
      },
      icon: "traffic",
      path: "/trafico",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 2400,
      entityCount: 80,
      clients: 3,
      chartField: "vehiclesPerMin",
      emitter: {
        enabled: true,
        name: "Sensor de tráfico",
        icon: "traffic",
        idPrefix: "via-",
        states: [],
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("avenue", [
            "Reforma",
            "Insurgentes",
            "Periférico",
            "Tlalpan",
            "Viaducto",
          ]),
          streamField.oneOf("lanes", [2, 3, 4], "INTEGER"),
        ],
        state: [
          state("vehiclesPerMin", "WAVE", [0, 120], [20, 45], 14, {
            periodMinutes: 90,
            decimals: 0,
          }),
          state("avgSpeed", "WAVE", [5, 80], [30, 50], 12, {
            periodMinutes: 90,
            unit: "km/h",
          }),
        ],
      },
    },
    { base: 34, swing: 14, noise: 5 },
    { mode: "DAILY", peakHour: 18, peakFactor: 4 },
    { active: ["OUT_OF_ORDER", "DUPLICATES"], outOfOrderPercent: 4, duplicatePercent: 1 },
  );
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Medidores eléctricos",
      fields: [
        streamField.id("meterId"),
        streamField.state("kwh"),
        streamField.state("voltage"),
        streamField.wave("watts", [850, 400, 120, 19, 2600]),
        streamField.trait("tariff"),
      ],
      unit: "W",
      eventsToday: 1_440_000,
      sample: { meterId: "med-212", kwh: 2140.6, voltage: 126.8, watts: 912, tariff: "doméstica" },
      icon: "bolt",
      path: "/medidores",
      channel: "SSE",
      status: "RUNNING",
      eventsPerMinute: 2,
      entityCount: 500,
      clients: 2,
      chartField: "watts",
      emitter: {
        enabled: true,
        name: "Medidor inteligente",
        icon: "bolt",
        idPrefix: "med-",
        states: [],
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("tariff", ["doméstica", "comercial", "industrial"]),
          streamField.oneOf("district", DISTRICTS),
          streamField.faker("installedYear", "INTEGER", "number.int", [2015, 2025]),
        ],
        state: [
          state("kwh", "UP", [0, 100000], [800, 9000], 0.9, { decimals: 2, unit: "kWh" }),
          state("voltage", "WAVE", [110, 135], [125, 129], 3, {
            periodMinutes: 45,
            unit: "V",
          }),
        ],
      },
    },
    { base: 850, swing: 400, noise: 120, spikeEvery: 19, spike: 2600, integer: true },
    { scope: "PER_ENTITY" },
    {
      active: ["MISSING_FIELDS", "WRONG_TYPES", "SCHEMA_DRIFT"],
      missingPercent: 2,
      wrongTypePercent: 1,
      driftEveryMinutes: 90,
    },
  );
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Contenedores de basura",
      fields: [
        streamField.id("containerId"),
        streamField.state("fillPercent", "INTEGER"),
        streamField.state("temperature"),
        streamField.trait("kind"),
        streamField.trait("district"),
      ],
      unit: "%",
      eventsToday: 86400,
      sample: {
        containerId: "cont-087",
        fillPercent: 62,
        temperature: 25.3,
        kind: "reciclable",
        district: "Norte",
      },
      icon: "cleaning",
      path: "/contenedores",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 60,
      entityCount: 150,
      clients: 2,
      chartField: "fillPercent",
      emitter: {
        enabled: true,
        name: "Contenedor inteligente",
        icon: "cleaning",
        idPrefix: "cont-",
        states: [],
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("kind", ["orgánico", "inorgánico", "reciclable"]),
          streamField.oneOf("district", DISTRICTS),
          streamField.oneOf("liters", [240, 360, 1100], "INTEGER"),
        ],
        state: [
          state("fillPercent", "CYCLE", [0, 100], [0, 90], 6, {
            decimals: 0,
            unit: "%",
          }),
          state("temperature", "DRIFT", [-10, 50], [20, 28], 0.05, { unit: "°C" }),
          state("battery", "DOWN", [0, 100], [40, 100], 0.3, { decimals: 0, unit: "%" }),
        ],
      },
    },
    { base: 55, swing: 30, noise: 6, integer: true },
    { mode: "RANDOM", minPerMinute: 30, maxPerMinute: 90 },
    {
      active: ["DISCONNECTS", "SLOW_CONSUMER", "REJECT_CONNECTIONS"],
      disconnectEveryMinutes: 20,
      disconnectSeconds: 10,
      stallEveryMinutes: 15,
      stallSeconds: 8,
      rejectPercent: 5,
      rejectStatus: 503,
    },
  );
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Estacionamientos",
      fields: [
        streamField.id("lotId"),
        streamField.state("freeSpots", "INTEGER"),
        streamField.trait("district"),
        streamField.faker("pricePerHour", "INTEGER", "number.int", [15, 40]),
      ],
      unit: "lugares",
      eventsToday: 21600,
      sample: { lotId: "park-09", freeSpots: 52, district: "Poniente", pricePerHour: 25 },
      icon: "parking",
      path: "/estacionamientos",
      channel: "SSE",
      status: "PAUSED",
      eventsPerMinute: 30,
      entityCount: 30,
      clients: 0,
      chartField: "freeSpots",
      emitter: {
        enabled: true,
        name: "Sensor de estacionamiento",
        icon: "parking",
        idPrefix: "park-",
        states: [],
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("district", DISTRICTS),
          streamField.oneOf("capacity", [60, 120, 250], "INTEGER"),
        ],
        state: [
          state("freeSpots", "WAVE", [0, 150], null, 30, {
            periodMinutes: 240,
            decimals: 0,
          }),
        ],
      },
    },
    { base: 48, swing: 30, noise: 4, integer: true },
    { mode: "DAILY", peakHour: 13, peakFactor: 2 },
    { active: ["TOKEN_EXPIRY", "SLOW_HANDSHAKE"], tokenMinutes: 15, handshakeSeconds: 4 },
  );
  addStream(
    "Ciudad Conectada",
    {
      name: "Viajes en bici",
      fields: [],
      unit: null,
      eventsToday: 9120,
      sample: {
        id: "8d1f2c40-5b8e-4f8e-9a51-0c2f5b9e7a13",
        fromStationId: 12,
        toStationId: 31,
        minutes: 14,
        electric: true,
        startedAt: "2026-12-08T08:42:10Z",
      },
      icon: "cycling",
      path: "/viajes",
      channel: "WEBSOCKET",
      status: "RUNNING",
      source: "RESOURCE",
      resourcePath: "/trips",
      resourceMode: "NEW",
      eventsPerMinute: 25,
      entityCount: 1,
      clients: 1,
      chartField: null,
    },
    { base: 25, swing: 10, noise: 4, integer: true },
    { mode: "BURSTS", burstEverySeconds: 120, burstSeconds: 20, burstPerMinute: 180 },
  );
  addStream(
    "Ciudad Conectada",
    {
      name: "Incidentes reportados",
      fields: [],
      unit: null,
      eventsToday: 1240,
      sample: {
        op: "updated",
        id: "b7a4c3e1-2f6d-4c8a-9e10-5d7f3a2b1c9e",
        kind: "bache",
        district: "Sur",
        severity: "media",
        status: "en atención",
      },
      icon: "risk",
      path: "/incidentes",
      channel: "SSE",
      status: "RUNNING",
      source: "RESOURCE",
      resourcePath: "/incidents",
      resourceMode: "CHANGES",
      eventsPerMinute: 4,
      entityCount: 1,
      clients: 3,
      chartField: null,
    },
    { base: 4, swing: 2, noise: 2, integer: true },
    { mode: "RANDOM", minPerMinute: 1, maxPerMinute: 12 },
    { active: ["MASS_DISCONNECT", "BROKEN_JSON"], massEveryMinutes: 60, brokenJsonPercent: 1 },
  );

  // Source states and notices. Chargers move between free, charging and failing; the car's charge
  // goes only while charging, and notices tell sessions, faults, overheating and a heartbeat.
  const charger = { chargerId: "carga-07", station: "Polanco" };
  const chargerNow = { powerKw: 46.8, temperature: 41.2, energyKwh: 18.4, vehicleSoc: 62 };
  addStream(
    "Ciudad Conectada",
    {
      ...fields,
      name: "Cargadores eléctricos",
      fields: [
        streamField.id("chargerId"),
        streamField.trait("station"),
        streamField.status("status"),
        streamField.state("powerKw"),
        streamField.state("temperature"),
        streamField.state("energyKwh"),
        streamField.faker("vehicleSoc", "INTEGER", "number.int", [5, 100]),
      ],
      // A car's charge is known only while one is plugged in.
      fieldStates: { vehicleSoc: ["charging"] },
      typeField: "event",
      eventName: "telemetry",
      notices: [
        {
          name: "session.started",
          trigger: on({ kind: "ENTER", states: ["charging"] }),
          fields: [
            streamField.oneOf("connector", ["CCS2", "Tipo 2", "CHAdeMO"]),
            streamField.faker("sessionId", "STRING", "string.numeric", [8]),
          ],
        },
        {
          name: "session.ended",
          trigger: on({ kind: "EXIT", states: ["charging"] }),
          fields: [streamField.faker("totalKwh", "NUMBER", "number.float", [5, 60, 1])],
        },
        {
          name: "fault",
          trigger: on({ kind: "ENTER", states: ["fault"] }),
          fields: [streamField.oneOf("code", ["E-GROUND", "E-COMM", "E-RCD", "E-CONTACTOR"])],
        },
        {
          name: "overheat",
          trigger: on({
            kind: "WHEN",
            condition: { value: "temperature", operator: "GT", number: 65 },
          }),
          fields: [streamField.fixed("severity", "alta")],
        },
        { name: "heartbeat", trigger: on({ kind: "EVERY", everySeconds: 60 }), fields: [] },
      ],
      noticeSamples: {
        "session.started": {
          event: "session.started",
          ...charger,
          status: "charging",
          ...chargerNow,
          powerKw: 3.1,
          energyKwh: 0.2,
          connector: "CCS2",
          sessionId: "40918273",
        },
        "session.ended": {
          event: "session.ended",
          ...charger,
          status: "available",
          powerKw: 0,
          temperature: 44.1,
          energyKwh: 0,
          vehicleSoc: null,
          totalKwh: 31.7,
        },
        fault: {
          event: "fault",
          ...charger,
          status: "fault",
          powerKw: 0,
          temperature: 52.3,
          energyKwh: 0,
          vehicleSoc: null,
          code: "E-GROUND",
        },
        overheat: {
          event: "overheat",
          ...charger,
          status: "charging",
          ...chargerNow,
          temperature: 67.4,
          severity: "alta",
        },
        heartbeat: {
          event: "heartbeat",
          ...charger,
          status: "available",
          powerKw: 0,
          temperature: 27.9,
          energyKwh: 0,
          vehicleSoc: null,
        },
      },
      unit: "kW",
      eventsToday: 88_214,
      sample: { event: "telemetry", ...charger, status: "charging", ...chargerNow },
      icon: "bolt",
      path: "/cargadores",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 240,
      entityCount: 16,
      clients: 2,
      chartField: "powerKw",
      emitter: {
        enabled: true,
        name: "Cargador",
        icon: "bolt",
        idPrefix: "carga-",
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("station", ["Polanco", "Roma", "Coyoacán", "Santa Fe"]),
          streamField.oneOf("maxKw", [22, 50, 150], "INTEGER"),
        ],
        state: [
          state("powerKw", "WAVE", [0, 150], [30, 60], 12, { periodMinutes: 20, unit: "kW" }),
          state("temperature", "DRIFT", [15, 90], [25, 45], 1.5, { unit: "°C" }),
          state("energyKwh", "UP", [0, 120], [0, 5], 40, { unit: "kWh" }),
        ],
        states: [
          {
            name: "available",
            startPercent: 55,
            minMinutes: 5,
            maxMinutes: 40,
            next: [
              { to: "charging", weight: 9 },
              { to: "fault", weight: 1 },
            ],
            silent: false,
            hold: [
              { value: "powerKw", to: 0 },
              { value: "energyKwh", to: 0 },
            ],
          },
          {
            name: "charging",
            startPercent: 40,
            minMinutes: 20,
            maxMinutes: 90,
            next: [
              { to: "available", weight: 19 },
              { to: "fault", weight: 1 },
            ],
            silent: false,
            hold: [],
          },
          {
            name: "fault",
            startPercent: 5,
            minMinutes: 10,
            maxMinutes: 45,
            next: [{ to: "available", weight: 1 }],
            silent: false,
            hold: [
              { value: "powerKw", to: 0 },
              { value: "energyKwh", to: 0 },
            ],
          },
        ],
      },
    },
    { base: 45, swing: 15, noise: 4 },
  );

  // A delivery fleet: couriers wait, go to pick up and deliver. Their position and order go only
  // while on an order, null otherwise; notices tell each step of the order.
  const courier = { courierId: "rep-04", zone: "Roma", vehicle: "moto" };
  const onOrder = { orderId: "5820417", lat: 19.41872, lng: -99.16243, speed: 28 };
  const noOrder = { orderId: null, lat: null, lng: null, speed: null };
  const working = ["to_pickup", "delivering"];
  addStream(
    "Logística Express",
    {
      ...fields,
      name: "Repartidores",
      fields: [
        streamField.id("courierId"),
        streamField.trait("zone"),
        streamField.trait("vehicle"),
        streamField.status("status"),
        streamField.state("battery", "INTEGER"),
        streamField.faker("orderId", "STRING", "string.numeric", [7]),
        streamField.faker("lat", "NUMBER", "location.latitude", [19.3, 19.5, 5]),
        streamField.faker("lng", "NUMBER", "location.longitude", [-99.2, -99, 5]),
        streamField.state("speed", "INTEGER"),
      ],
      fieldStates: { orderId: working, lat: working, lng: working, speed: working },
      typeField: "type",
      eventName: "location",
      notices: [
        {
          name: "order.assigned",
          trigger: on({ kind: "ENTER", states: ["to_pickup"] }),
          fields: [
            streamField.oneOf("store", ["Farmacia Central", "Tacos El Güero", "Súper Norte"]),
          ],
        },
        {
          name: "order.picked_up",
          trigger: on({ kind: "ENTER", states: ["delivering"] }),
          fields: [],
        },
        {
          name: "order.delivered",
          trigger: on({ kind: "EXIT", states: ["delivering"] }),
          fields: [streamField.faker("minutes", "INTEGER", "number.int", [12, 48])],
        },
        {
          name: "battery.low",
          trigger: on({
            kind: "WHEN",
            condition: { value: "battery", operator: "LT", number: 15 },
          }),
          fields: [],
        },
        { name: "ping", trigger: on({ kind: "EVERY", everySeconds: 120 }), fields: [] },
      ],
      noticeSamples: {
        "order.assigned": {
          type: "order.assigned",
          ...courier,
          status: "to_pickup",
          battery: 71,
          ...onOrder,
          store: "Tacos El Güero",
        },
        "order.picked_up": {
          type: "order.picked_up",
          ...courier,
          status: "delivering",
          battery: 69,
          ...onOrder,
        },
        "order.delivered": {
          type: "order.delivered",
          ...courier,
          status: "idle",
          battery: 63,
          ...noOrder,
          minutes: 27,
        },
        "battery.low": {
          type: "battery.low",
          ...courier,
          status: "to_pickup",
          battery: 14,
          ...onOrder,
        },
        ping: { type: "ping", ...courier, status: "idle", battery: 80, ...noOrder },
      },
      unit: "%",
      eventsToday: 41_930,
      sample: { type: "location", ...courier, status: "delivering", battery: 64, ...onOrder },
      icon: "truck",
      path: "/repartidores",
      channel: "WEBSOCKET",
      status: "RUNNING",
      eventsPerMinute: 180,
      entityCount: 30,
      clients: 3,
      chartField: "battery",
      emitter: {
        enabled: true,
        name: "Repartidor",
        icon: "truck",
        idPrefix: "rep-",
        seed: 0,
        pinned: {},
        traits: [
          streamField.oneOf("zone", ["Roma", "Condesa", "Narvarte", "Del Valle", "Centro"]),
          streamField.oneOf("vehicle", ["moto", "bici", "auto"]),
        ],
        state: [
          state("battery", "DOWN", [0, 100], [40, 100], 6, { decimals: 0, unit: "%" }),
          state("speed", "DRIFT", [0, 60], [15, 35], 4, { decimals: 0, unit: "km/h" }),
        ],
        states: [
          {
            name: "idle",
            startPercent: 40,
            minMinutes: 2,
            maxMinutes: 15,
            next: [
              { to: "to_pickup", weight: 6 },
              { to: "offline", weight: 1 },
            ],
            silent: false,
            hold: [],
          },
          {
            name: "to_pickup",
            startPercent: 20,
            minMinutes: 5,
            maxMinutes: 15,
            next: [{ to: "delivering", weight: 1 }],
            silent: false,
            hold: [],
          },
          {
            name: "delivering",
            startPercent: 30,
            minMinutes: 10,
            maxMinutes: 35,
            next: [{ to: "idle", weight: 1 }],
            silent: false,
            hold: [],
          },
          {
            name: "offline",
            startPercent: 10,
            minMinutes: 30,
            maxMinutes: 120,
            next: [{ to: "idle", weight: 1 }],
            silent: true,
            hold: [],
          },
        ],
      },
    },
    { base: 62, swing: 10, noise: 3, integer: true },
  );

  // Bedside monitors: patients drift between stable, watch and critical. Vital signs go with the
  // rhythm in every state; notices for alarms raised and cleared, and for low oxygen.
  const bed = { monitorId: "cama-12", ward: "UCI" };
  addStream(
    "Clínica Salud+",
    {
      ...fields,
      name: "Monitores de pacientes",
      fields: [
        streamField.id("monitorId"),
        streamField.trait("ward"),
        streamField.status("condition"),
        streamField.state("heartRate", "INTEGER"),
        streamField.state("spo2", "INTEGER"),
        streamField.state("temperature"),
      ],
      typeField: "kind",
      eventName: "vitals",
      notices: [
        {
          name: "alarm.raised",
          trigger: on({ kind: "ENTER", states: ["critical"] }),
          fields: [streamField.fixed("priority", "alta")],
        },
        {
          name: "alarm.cleared",
          trigger: on({ kind: "EXIT", states: ["critical"] }),
          fields: [],
        },
        {
          name: "spo2.low",
          trigger: on({ kind: "WHEN", condition: { value: "spo2", operator: "LT", number: 90 } }),
          fields: [],
        },
      ],
      noticeSamples: {
        "alarm.raised": {
          kind: "alarm.raised",
          ...bed,
          condition: "critical",
          heartRate: 134,
          spo2: 86,
          temperature: 38.4,
          priority: "alta",
        },
        "alarm.cleared": {
          kind: "alarm.cleared",
          ...bed,
          condition: "watch",
          heartRate: 102,
          spo2: 93,
          temperature: 37.9,
        },
        "spo2.low": {
          kind: "spo2.low",
          ...bed,
          condition: "watch",
          heartRate: 96,
          spo2: 89,
          temperature: 37.6,
        },
      },
      unit: null,
      eventsToday: 345_600,
      sample: {
        kind: "vitals",
        ...bed,
        condition: "stable",
        heartRate: 78,
        spo2: 97,
        temperature: 36.8,
      },
      icon: "health",
      path: "/monitores",
      channel: "SSE",
      status: "RUNNING",
      eventsPerMinute: 240,
      entityCount: 12,
      clients: 2,
      chartField: null,
      emitter: {
        enabled: true,
        name: "Monitor de cama",
        icon: "health",
        idPrefix: "cama-",
        seed: 0,
        pinned: {},
        traits: [streamField.oneOf("ward", ["UCI", "Urgencias", "Piso 3"])],
        state: [
          state("heartRate", "WAVE", [40, 180], [65, 90], 8, {
            periodMinutes: 15,
            decimals: 0,
            unit: "lpm",
          }),
          state("spo2", "DRIFT", [80, 100], [94, 99], 0.5, { decimals: 0, unit: "%" }),
          state("temperature", "DRIFT", [35, 41], [36.4, 37.2], 0.05, { unit: "°C" }),
        ],
        states: [
          {
            name: "stable",
            startPercent: 75,
            minMinutes: 30,
            maxMinutes: 240,
            next: [{ to: "watch", weight: 1 }],
            silent: false,
            hold: [],
          },
          {
            name: "watch",
            startPercent: 20,
            minMinutes: 10,
            maxMinutes: 60,
            next: [
              { to: "stable", weight: 3 },
              { to: "critical", weight: 1 },
            ],
            silent: false,
            hold: [],
          },
          {
            name: "critical",
            startPercent: 5,
            minMinutes: 5,
            maxMinutes: 20,
            next: [{ to: "watch", weight: 1 }],
            silent: false,
            hold: [],
          },
        ],
      },
    },
    { base: 25, swing: 5, noise: 3, integer: true },
  );

  const { webhooks, webhookDeliveries } = webhookSeed(projects, streams, resources);

  return {
    users,
    projects,
    endpoints,
    resources,
    streams,
    webhooks,
    webhookDeliveries,
    snapshots: [],
    scenarios: [],
    sequences: [],
    tokens: [],
    connections: [],
    destinations: [],
    sessionUserId: null,
  };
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
