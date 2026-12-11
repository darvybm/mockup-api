// Checks the web app's API contract (src/lib/api/schema.d.ts) against the OpenAPI document the
// server publishes (exported by the server's build to mockup-api-server/build/openapi.json).
//
// - An operation both describe must agree: the server's success responses must fit what the app
//   expects, and what the app sends (body, path and query parameters) must fit what the server
//   accepts. TypeScript decides, from the server's types generated with openapi-typescript.
// - An operation only the app describes is still to be implemented: listed, not an error.
// - An operation only the server serves is an error: the app's contract must describe it.
//
// Usage: node scripts/contract/check.mjs [path/to/openapi.json]

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, "../..");
const GENERATED = join(HERE, ".generated");
const DOCUMENT = resolve(process.argv[2] ?? join(APP, "../mockup-api-server/build/openapi.json"));
const APP_CONTRACT = join(APP, "src/lib/api/schema.d.ts");
// Differences already known and planned, one per line as the report prints them. They are
// reported but do not fail the check; once one is fixed, the check asks to remove its line.
const KNOWN = join(HERE, "known-differences.txt");
const METHODS = ["get", "put", "post", "delete", "patch"];

if (!existsSync(DOCUMENT)) {
  console.error(`No server document at ${DOCUMENT}.`);
  console.error("Build the server first: (cd mockup-api-server && ./gradlew build)");
  process.exit(2);
}

/** The operations of the server's document, as "METHOD /path". */
function serverOperations() {
  const document = JSON.parse(readFileSync(DOCUMENT, "utf8"));
  const found = [];
  for (const [path, item] of Object.entries(document.paths ?? {})) {
    for (const method of METHODS) if (item[method]) found.push({ path, method });
  }
  return found;
}

/** The operations the app's contract declares: `get: operations[...]`, not `get?: never`. */
function appOperations() {
  const text = readFileSync(APP_CONTRACT, "utf8");
  const start = text.indexOf("export interface paths {");
  const end = text.indexOf("\nexport type webhooks", start);
  const block = text.slice(start, end === -1 ? undefined : end);
  const found = [];
  let path = null;
  for (const line of block.split("\n")) {
    const opened = /^ {4}"([^"]+)": \{$/.exec(line);
    if (opened) {
      path = opened[1];
      continue;
    }
    const declared = /^ {8}(get|put|post|delete|patch): operations\[/.exec(line);
    if (path && declared) found.push({ path, method: declared[1] });
  }
  return found;
}

const key = ({ method, path }) => `${method.toUpperCase()} ${path}`;
const server = serverOperations();
const app = appOperations();
const appKeys = new Set(app.map(key));
const serverKeys = new Set(server.map(key));
const shared = server.filter((operation) => appKeys.has(key(operation)));
const pending = app.filter((operation) => !serverKeys.has(key(operation)));
const undeclared = server.filter((operation) => !appKeys.has(key(operation)));

// The server's types, in the same shape the app's contract has.
mkdirSync(GENERATED, { recursive: true });
const serverTypes = join(GENERATED, "server.d.ts");
// Through the package manager that ran this script (pnpm contract:check), or pnpm itself.
const manager = process.env.npm_execpath;
const [command, prefix] =
  manager?.endsWith(".js") || manager?.endsWith(".cjs")
    ? [process.execPath, [manager]]
    : ["pnpm", []];
execFileSync(
  command,
  [
    ...prefix,
    "dlx",
    "--package=openapi-typescript@7.13.0",
    "--package=typescript@5.9.3",
    "openapi-typescript",
    DOCUMENT,
    "-o",
    serverTypes,
  ],
  { stdio: "pipe", shell: command === "pnpm" && process.platform === "win32" },
);

// One type assertion per direction of each shared operation; TypeScript reports the ones that
// do not hold, and their line says which.
const labels = new Map();
const lines = [
  `import type { paths as App } from "${relative(GENERATED, APP_CONTRACT)
    .replaceAll("\\", "/")
    .replace(/\.d\.ts$/, "")}";`,
  'import type { paths as Server } from "./server";',
  "",
  'type Json<T> = T extends { content: { "application/json": infer C } } ? C : never;',
  "type Ok<O> = O extends { responses: infer R }",
  "  ? { [S in keyof R]: S extends 200 | 201 | 204 ? Json<R[S]> : never }[keyof R]",
  "  : never;",
  "type Body<O> = O extends { requestBody?: infer B } ? Json<NonNullable<B>> : never;",
  "type Part<O, K extends string> = O extends { parameters: infer P }",
  "  ? P extends Record<K, infer V> ? NonNullable<V> : never",
  "  : never;",
  "type Fits<A, B> = [A] extends [B] ? true : false;",
  "type Holds<T extends true> = T;",
  "",
];
const assert = (label, check) => {
  lines.push(`export type C${lines.length} = Holds<${check}>;`);
  labels.set(lines.length, label);
};
for (const operation of shared) {
  const name = key(operation);
  const mine = `App["${operation.path}"]["${operation.method}"]`;
  const srv = `Server["${operation.path}"]["${operation.method}"]`;
  assert(`${name}: the response does not fit the app`, `Fits<Ok<${srv}>, Ok<${mine}>>`);
  assert(`${name}: the body does not fit the server`, `Fits<Body<${mine}>, Body<${srv}>>`);
  assert(
    `${name}: the path parameters do not fit the server`,
    `Fits<Part<${mine}, "path">, Part<${srv}, "path">>`,
  );
  assert(
    `${name}: the query parameters do not fit the server`,
    `Fits<Part<${mine}, "query">, Part<${srv}, "query">>`,
  );
}
const checkFile = join(GENERATED, "check.ts");
writeFileSync(checkFile, `${lines.join("\n")}\n`);
writeFileSync(
  join(GENERATED, "tsconfig.json"),
  JSON.stringify(
    {
      compilerOptions: {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        module: "esnext",
        moduleResolution: "bundler",
        target: "es2022",
        types: [],
      },
      files: ["check.ts"],
    },
    null,
    2,
  ),
);

let output = "";
try {
  execFileSync(
    process.execPath,
    [
      join(APP, "node_modules/typescript/bin/tsc"),
      "-p",
      join(GENERATED, "tsconfig.json"),
      "--pretty",
      "false",
    ],
    { stdio: "pipe" },
  );
} catch (error) {
  output = `${error.stdout ?? ""}${error.stderr ?? ""}`;
}
const mismatches = new Set();
const other = [];
for (const line of output.split("\n")) {
  const at = /check\.ts\((\d+),\d+\): error/.exec(line);
  if (at && labels.has(Number(at[1]))) mismatches.add(labels.get(Number(at[1])));
  else if (line.trim()) other.push(line);
}

const known = new Set(
  existsSync(KNOWN)
    ? readFileSync(KNOWN, "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith("#"))
    : [],
);
const unknown = [...mismatches].filter((mismatch) => !known.has(mismatch));
const stillKnown = [...mismatches].filter((mismatch) => known.has(mismatch));
const fixed = [...known].filter((entry) => !mismatches.has(entry));

const total = app.length;
const implemented = total - pending.length;
console.log(`Contract: ${implemented} of ${total} operations implemented by the server.`);
if (pending.length > 0) {
  console.log(`\nStill to implement (${pending.length}):`);
  for (const operation of pending) console.log(`  ${key(operation)}`);
}
if (undeclared.length > 0) {
  console.log(`\nServed but not in the app's contract (${undeclared.length}):`);
  for (const operation of undeclared) console.log(`  ${key(operation)}`);
}
if (unknown.length > 0) {
  console.log(`\nImplemented but different (${unknown.length}):`);
  for (const mismatch of unknown) console.log(`  ${mismatch}`);
}
if (stillKnown.length > 0) {
  console.log(`\nKnown differences, still to fix (${stillKnown.length}):`);
  for (const mismatch of stillKnown) console.log(`  ${mismatch}`);
}
if (fixed.length > 0) {
  console.log(`\nFixed: remove these lines from ${relative(APP, KNOWN)} (${fixed.length}):`);
  for (const entry of fixed) console.log(`  ${entry}`);
}
if (other.length > 0) {
  console.log("\nThe check itself did not compile:");
  for (const line of other) console.log(`  ${line}`);
}
const failed = undeclared.length > 0 || unknown.length > 0 || fixed.length > 0 || other.length > 0;
process.exit(failed ? 1 : 0);
