<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark-bg.svg">
    <img src="docs/brand/logo.svg" alt="MockupAPI" height="56">
  </picture>
</p>

<p align="center">
  Open source platform to build mock REST APIs: realistic data, response rules and a contract that
  looks like your real backend, ready while the real one is being built.
</p>

<p align="center">
  <a href="https://github.com/darvybm/mockup-api/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/darvybm/mockup-api/ci.yml?branch=main&style=flat-square&label=CI&labelColor=0E1116" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-E66933?style=flat-square&labelColor=0E1116" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/status-rebuilding-E66933?style=flat-square&labelColor=0E1116" alt="Status: rebuilding">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java_21-0E1116?style=for-the-badge&logo=openjdk&logoColor=white" alt="Java 21">
  <img src="https://img.shields.io/badge/Spring_Boot_4-0E1116?style=for-the-badge&logo=springboot&logoColor=6DB33F" alt="Spring Boot 4">
  <img src="https://img.shields.io/badge/PostgreSQL_18-0E1116?style=for-the-badge&logo=postgresql&logoColor=4169E1" alt="PostgreSQL 18">
  <img src="https://img.shields.io/badge/React_19-0E1116?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-0E1116?style=for-the-badge&logo=typescript&logoColor=3178C6" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-0E1116?style=for-the-badge&logo=tailwindcss&logoColor=06B6D4" alt="Tailwind CSS">
</p>

> [!NOTE]
> MockupAPI is being rebuilt. The backend described here is complete; the new interface is under
> active development and the screenshots will be added once it is ready.

## Table of contents

- [What it does](#what-it-does)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Development](#development)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

## What it does

Create a project, define its endpoints, and call them right away at a public base URL such as
`https://your-host/m/k3x9q2/books`. Any client can use them: a web or mobile app, Postman, a script
or another backend.

- **Endpoints with any route**, including path parameters (`/books/{id}`), for every HTTP method.
- **Several responses per endpoint**, chosen by rules on headers, query parameters, path
  parameters or JSON body fields, with priorities and a default response.
- **Response templates** that echo data from the request.
- **Latency and failure simulation**: random delays and a configurable error rate.
- **Per-project authentication** for the mocks: API key, Bearer JWT or Basic.
- **CORS** configurable per project.
- **Accounts and roles**: users sign in to manage their own projects; administrators manage users.
- **Management API** documented with OpenAPI, with errors in the RFC 9457 problem details format.

## Architecture

MockupAPI is a monorepo with two independent applications, deployed separately and served under
the same domain.

The **web app** is a single-page React application. It holds the public pages (`/` and `/login`)
and the console under `/app`, where users manage their projects. It has no data of its own: every
screen reads and writes through the management API.

The **server** is a Spring Boot application with two public faces. The **management API**
(`/api/...`) is what the web app uses to sign in and to manage projects, endpoints and users; it
keeps the session in a cookie and protects every change with a CSRF token. The **mock engine**
(`/m/{projectId}/...`) answers the mock APIs themselves: it finds the endpoint that matches each
incoming request, checks the project's authentication, evaluates the response rules, applies the
simulated latency and failures, and returns the response. Mock routes are stateless and open to any
client, so they can be called from a browser, a mobile app or another service. Both faces work on
the same **PostgreSQL** database.

| Part | Stack |
|---|---|
| **Server** (`mockup-api-server`) | Java 21, Spring Boot 4, Spring Security (session and CSRF cookie), Spring Data JPA, Flyway, PostgreSQL, springdoc-openapi |
| **Web app** (`mockup-api-app`) | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form with Zod, i18next |
| **Quality** | JUnit 5 and Testcontainers, Vitest with Testing Library and MSW, Spotless, Oxlint, Prettier, GitHub Actions |

Both applications share an origin: in development the Vite server forwards `/api`, `/m` and the API
docs to Spring Boot, so the session cookie and CSRF protection work without CORS. The web app types
its API calls with TypeScript types generated from the server's OpenAPI document.

## Getting started

### Requirements

- **JDK 21**
- **Node.js 24** and **pnpm 12**
- **Docker**, used to run PostgreSQL in development

### 1. Start the server

```bash
cd mockup-api-server
./gradlew bootRun
```

Spring Boot starts PostgreSQL from `compose.yaml` on its own, applies the database migrations and
loads two sample projects. The server listens on `http://localhost:8080`.

In development you can sign in with:

| Username | Password |
|---|---|
| `admin` | `admin123` |

These credentials exist only in the `dev` profile. In any other environment the administrator gets
a generated password, printed once in the log, or the one set in `MOCKUPAPI_ADMIN_PASSWORD`.

### 2. Start the web app

```bash
cd mockup-api-app
pnpm install
pnpm dev
```

Open `http://localhost:5173`. If the server runs on another port, copy `.env.example` to
`.env.local` and set `API_PROXY_TARGET`.

The web app can also run without the server, on in-browser mocks: set `VITE_USE_MOCKS=true` in
`.env.local` and sign in with `admin` / `admin123`. The mocks implement every screen; the server
implements a growing part of them (see [The API contract](#the-api-contract)).

### 3. Explore the API

- Interactive API docs: `http://localhost:8080/swagger-ui.html`
- OpenAPI document: `http://localhost:8080/v3/api-docs`

## Project structure

```
mockup-api/
├── mockup-api-server/          Spring Boot server
│   └── src/main/java/.../
│       ├── config/             security, OpenAPI, JPA auditing
│       ├── controller/         management API (api/) and mock engine (engine/)
│       ├── engine/             route matching, rules, auth, latency and failures
│       ├── service/            business logic
│       ├── model/              entities and enums
│       ├── dto/, mapper/       request and response models
│       ├── validation/         custom constraints
│       └── exception/          RFC 9457 error handling
├── mockup-api-app/             React web app
│   └── src/
│       ├── app/                providers and routes
│       ├── features/           one folder per feature (auth, projects, ...)
│       ├── components/         shared UI
│       ├── lib/api/            typed API client and generated types
│       └── i18n/               interface texts
└── docs/                       documentation assets
```

## Development

| Task | Server (`mockup-api-server`) | Web app (`mockup-api-app`) |
|---|---|---|
| Run | `./gradlew bootRun` | `pnpm dev` |
| Test | `./gradlew test` | `pnpm test` |
| Format | `./gradlew spotlessApply` | `pnpm format` |
| Lint and type-check | `./gradlew build` | `pnpm lint` and `pnpm typecheck` |
| Full check (as in CI) | `./gradlew build` | `pnpm lint && pnpm format:check && pnpm test && pnpm build` |
| Contract check | `./gradlew build` first | `pnpm contract:check` |

### The API contract

`mockup-api-app/src/lib/api/schema.d.ts` is the contract between the web app and the server. It
describes every operation the screens use, including those the server does not implement yet, and
it is edited by hand: the server implements it, not the other way around.

The server's build exports the OpenAPI document it publishes to `build/openapi.json`. The contract
check compares both and fails when an operation the server implements differs from the contract,
or when the server serves one the contract does not describe. Operations still to implement are
listed, not reported as errors.

```bash
cd mockup-api-server && ./gradlew build
cd ../mockup-api-app && pnpm contract:check
```

CI runs the same check after the server build.

## Roadmap

- New interface for every screen, with light and dark themes
- Resources with state: a schema, realistic generated data and a full CRUD with pagination,
  filters, relations and snapshots
- A powerful fake data generator with locales, related fields, relations and reproducible seeds
- Configurable contract per project: pagination style, response envelope, naming convention and
  error format
- Live request inspector and an in-app console
- Import from OpenAPI and cURL; export and import projects as JSON
- Webhook simulation and real-time data streams (Server-Sent Events and WebSocket)
- Optional AI-assisted data generation with your own model provider
- Docker Compose setup for self-hosting

## Contributing

Contributions are welcome. Please open an issue to discuss larger changes first. Before sending a
pull request, run the full check for the part you changed (see [Development](#development)); CI
runs the same commands.

### Contributors

<table>
  <tr>
    <td align="center" width="120">
      <a href="https://github.com/darvybm">
        <img src="https://images.weserv.nl/?url=github.com/darvybm.png&w=88&h=88&fit=cover&mask=circle" width="88" alt="darvybm"><br>
        <sub><b>darvybm</b></sub>
      </a>
    </td>
    <td align="center" width="120">
      <a href="https://github.com/AnthonyBeato">
        <img src="https://images.weserv.nl/?url=github.com/AnthonyBeato.png&w=88&h=88&fit=cover&mask=circle" width="88" alt="AnthonyBeato"><br>
        <sub><b>AnthonyBeato</b></sub>
      </a>
    </td>
    <td align="center" width="120">
      <a href="https://github.com/rubemvieira">
        <img src="https://images.weserv.nl/?url=github.com/rubemvieira.png&w=88&h=88&fit=cover&mask=circle" width="88" alt="rubemvieira"><br>
        <sub><b>rubemvieira</b></sub>
      </a>
    </td>
  </tr>
</table>

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

## Contact

<p align="center">
  <a href="https://www.linkedin.com/in/darvybm"><img src="https://img.shields.io/badge/LinkedIn-darvybm-0E1116?style=for-the-badge&logo=linkedin&logoColor=white&labelColor=0A66C2" alt="LinkedIn: darvybm"></a>
  <a href="https://github.com/darvybm"><img src="https://img.shields.io/badge/GitHub-darvybm-0E1116?style=for-the-badge&logo=github&logoColor=white&labelColor=24292F" alt="GitHub: darvybm"></a></p>
