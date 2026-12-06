import { fakerES_MX as faker } from "@faker-js/faker";

import type { EndpointResponse, HttpMethod } from "./types";

type Rule = EndpointResponse["rules"][number];

/** A response of the sample Pokédex API; what is not given takes a plain default. */
function reply(
  spec: Partial<Omit<EndpointResponse, "id" | "body" | "rules">> & {
    name: string;
    body?: unknown;
    rules?: Array<Omit<Rule, "id">>;
  },
): EndpointResponse {
  const { body, rules = [], ...rest } = spec;
  return {
    id: faker.string.uuid(),
    defaultResponse: rules.length === 0,
    priority: 0,
    matchMode: "ALL",
    statusCode: 200,
    contentType: "application/json",
    headers: {},
    templated: false,
    delayMinMs: 0,
    delayMaxMs: 0,
    failureRate: 0,
    failureStatusCode: 503,
    ...rest,
    body: body === undefined ? null : JSON.stringify(body, null, 2),
    rules: rules.map((rule) => Object.assign({ id: faker.string.uuid() }, rule)),
  };
}

const problem = (status: number, title: string, detail: string) => ({
  type: `https://pokedex.example/problems/${title.toLowerCase().replaceAll(" ", "-")}`,
  title,
  status,
  detail,
});

const PIKACHU = {
  id: 25,
  name: "pikachu",
  types: ["electric"],
  height: 0.4,
  weight: 6,
  abilities: ["static", "lightning-rod"],
  stats: { hp: 35, attack: 55, defense: 40, speed: 90 },
  sprite: "https://pokedex.example/sprites/25.png",
};

/**
 * Responses, rules, headers, latency and failures of each sample Pokédex endpoint, so the console
 * shows a realistic API: pagination headers, conditional answers, validation errors and chaos.
 */
const POKEDEX: Record<string, EndpointResponse[]> = {
  "GET /pokemon": [
    reply({
      name: "Lista paginada",
      headers: { "X-Total-Count": "151", "Cache-Control": "public, max-age=300" },
      delayMinMs: 80,
      delayMaxMs: 240,
      body: {
        count: 151,
        next: "/pokemon?page=2",
        results: [
          { id: 1, name: "bulbasaur", types: ["grass", "poison"] },
          { id: 4, name: "charmander", types: ["fire"] },
          { id: 7, name: "squirtle", types: ["water"] },
          { id: 25, name: "pikachu", types: ["electric"] },
        ],
      },
    }),
    reply({
      name: "Filtrado por tipo fuego",
      priority: 1,
      headers: { "X-Total-Count": "12" },
      rules: [{ source: "QUERY", key: "type", operator: "EQUALS", value: "fire" }],
      body: {
        count: 12,
        results: [
          { id: 4, name: "charmander", types: ["fire"] },
          { id: 37, name: "vulpix", types: ["fire"] },
          { id: 58, name: "growlithe", types: ["fire"] },
        ],
      },
    }),
    reply({
      name: "Límite demasiado alto",
      priority: 2,
      statusCode: 400,
      contentType: "application/problem+json",
      rules: [
        { source: "QUERY", key: "limit", operator: "REGEX", value: "^([2-9]\\d{2}|\\d{4,})$" },
      ],
      body: problem(400, "Invalid limit", "limit must be between 1 and 199"),
    }),
  ],
  "GET /pokemon/{id}": [
    reply({
      name: "Pokémon encontrado",
      headers: { ETag: '"pk-25-v3"', "Cache-Control": "public, max-age=3600" },
      delayMinMs: 40,
      delayMaxMs: 120,
      body: PIKACHU,
    }),
    reply({
      name: "Variante shiny",
      priority: 1,
      rules: [{ source: "HEADER", key: "X-Variant", operator: "EQUALS", value: "shiny" }],
      body: { ...PIKACHU, shiny: true, sprite: "https://pokedex.example/sprites/shiny/25.png" },
    }),
    reply({
      name: "No existe en la Pokédex",
      priority: 2,
      statusCode: 404,
      contentType: "application/problem+json",
      rules: [{ source: "PATH_PARAM", key: "id", operator: "REGEX", value: "^(0|\\d{4,})$" }],
      body: problem(404, "Pokemon not found", "No pokémon with that number in the national dex"),
    }),
    reply({
      name: "Id no numérico",
      priority: 3,
      statusCode: 400,
      contentType: "application/problem+json",
      rules: [{ source: "PATH_PARAM", key: "id", operator: "REGEX", value: "\\D" }],
      body: problem(400, "Invalid id", "The id must be a number"),
    }),
  ],
  "GET /pokemon/{id}/evolutions": [
    reply({
      name: "Cadena evolutiva",
      body: {
        chain: [
          { id: 172, name: "pichu", trigger: null },
          { id: 25, name: "pikachu", trigger: "friendship" },
          { id: 26, name: "raichu", trigger: "thunder-stone" },
        ],
      },
    }),
  ],
  "GET /types": [
    reply({
      name: "Tipos",
      headers: { "Cache-Control": "public, max-age=86400" },
      delayMinMs: 50,
      delayMaxMs: 50,
      body: ["normal", "fire", "water", "grass", "electric", "psychic", "dragon", "fairy"],
    }),
  ],
  "GET /moves": [
    reply({
      name: "Movimientos",
      delayMinMs: 300,
      delayMaxMs: 900,
      failureRate: 20,
      failureStatusCode: 503,
      body: {
        results: [
          { name: "thunderbolt", type: "electric", power: 90, accuracy: 100 },
          { name: "flamethrower", type: "fire", power: 90, accuracy: 100 },
          { name: "surf", type: "water", power: 90, accuracy: 100 },
        ],
      },
    }),
  ],
  "POST /teams": [
    reply({
      name: "Equipo creado",
      statusCode: 201,
      headers: { Location: "/teams/88" },
      delayMinMs: 150,
      delayMaxMs: 400,
      body: { id: 88, name: "Mi equipo", members: [25, 6, 9], createdAt: "2026-12-06T10:15:00Z" },
    }),
    reply({
      name: "Faltan miembros",
      priority: 1,
      statusCode: 422,
      contentType: "application/problem+json",
      rules: [{ source: "BODY", key: "$.members", operator: "NOT_EXISTS", value: null }],
      body: problem(422, "Missing members", "A team needs between 1 and 6 members"),
    }),
    reply({
      name: "Nombre reservado",
      priority: 2,
      statusCode: 409,
      contentType: "application/problem+json",
      rules: [{ source: "BODY", key: "$.name", operator: "EQUALS", value: "Equipo Rocket" }],
      body: problem(409, "Name taken", "That team name is reserved"),
    }),
  ],
  "PATCH /teams/{id}": [
    reply({
      name: "Equipo actualizado",
      headers: { ETag: '"team-88-v2"' },
      body: { id: 88, name: "Equipo eléctrico", members: [25, 26, 135] },
    }),
    reply({
      name: "Versión desactualizada",
      priority: 1,
      statusCode: 409,
      contentType: "application/problem+json",
      matchMode: "ANY",
      rules: [
        { source: "HEADER", key: "If-Match", operator: "NOT_EXISTS", value: null },
        { source: "HEADER", key: "If-Match", operator: "NOT_EQUALS", value: '"team-88-v2"' },
      ],
      body: problem(409, "Version conflict", "Send the current ETag in If-Match"),
    }),
    reply({
      name: "Equipo inexistente",
      priority: 2,
      statusCode: 404,
      contentType: "application/problem+json",
      rules: [{ source: "PATH_PARAM", key: "id", operator: "EQUALS", value: "999" }],
      body: problem(404, "Team not found", "No team with that id"),
    }),
  ],
};

/** The hand-written responses of a sample Pokédex route, if it has them. */
export function pokedexResponses(
  method: HttpMethod,
  pathTemplate: string,
): EndpointResponse[] | undefined {
  return POKEDEX[`${method} ${pathTemplate}`];
}
