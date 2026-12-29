<div align="center">

# MockForge

**A live API mock server with schema drift detection.**

Serve realistic responses from a public URL, watch every call stream in live, and get told the moment a real payload stops matching your contract.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-6%2B-47A248?logo=mongodb&logoColor=white)
![Mongoose](https://img.shields.io/badge/Mongoose-8.9-880000?logo=mongoose&logoColor=white)
![React](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)
![React Router](https://img.shields.io/badge/React%20Router-6.28-CA4245?logo=reactrouter&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?logo=vite&logoColor=white)
![JWT](https://img.shields.io/badge/Auth-JWT-000000?logo=jsonwebtokens&logoColor=white)
![bcrypt](https://img.shields.io/badge/Passwords-bcrypt-003A70)
![SSE](https://img.shields.io/badge/Live%20traffic-Server--Sent%20Events-7fd6a4)
![License](https://img.shields.io/badge/License-MIT-blue)

</div>

---

## Table of contents

- [Why MockForge](#why-mockforge)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Using the mock](#using-the-mock)
- [How drift detection works](#how-drift-detection-works)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [Production build](#production-build)
- [Security notes](#security-notes)
- [Roadmap](#roadmap)
- [License](#license)

## Why MockForge

Frontend and mobile teams often build against an API that doesn't exist yet, or against a staging service that changes without warning. MockForge gives you:

- A **public mock URL** per project that behaves like the real service.
- **Contracts** learned from live traffic, so you never hand-write a schema from scratch.
- **Drift alerts** that name the exact JSON path that changed, the expected type, and the actual type.

## Screenshots

Screenshots are listed in the order you'd meet the pages: onboarding, then the workspace, then the tools.

### 1. Sign in

![Sign in page](/screenshots/01-login.png)

### 2. Create an account

![Create account page](/screenshots/02-register.png)

### 3. Overview dashboard

![Overview dashboard with stats, projects, and recent drift](/screenshots/03-dashboard.png)

### 4. Projects

![Projects grid with create project dialog](/screenshots/04-projects.png)

### 5. Project endpoints

![Project header with metrics, sparkline, and endpoint list](/screenshots/05-project-endpoints.png)

### 6. Endpoint editor

![Endpoint editor with responses, live tester, contract, and upstream probe](/screenshots/06-endpoint-editor.png)

### 7. Live traffic

![Streaming request table with filters and expandable payloads](/screenshots/07-live-traffic.png)

### 8. Drift center

![Open drift events with expected and actual values, and the contract checker](/screenshots/08-drift-center.png)

### 9. Project settings

![Project settings with chaos and latency controls](/screenshots/09-settings.png)

## Features

**Mock server**

- Public mock base URL per project: `/mock/<project-slug>`
- Any HTTP method and path, with `:param` segments and static-over-dynamic route priority
- Multiple named responses per endpoint, with one marked **Live** and switchable instantly
- Enable or disable individual endpoints without deleting them

**Response templating**

- `{{params.id}}`, `{{query.page}}`, `{{body.email}}` read from the incoming request
- `{{$uuid}}`, `{{$now}}`, `{{$randomInt}}` generate values per request
- Templates stay valid JSON, even when input contains quotes or backslashes

**Chaos and latency**

- Project-wide base delay for testing loading states
- Per-response delay for slow endpoints
- Failure rate that randomly returns `500` for testing retries and error screens

**Live traffic**

- Requests stream to the console in real time over Server-Sent Events
- Pause and resume, with buffered events while paused
- Filter by all, errors, drift, or unmatched requests
- Expand any row to inspect request and response bodies

**Schema drift detection**

- Contracts are learned from the first live request and response
- Edit contracts by hand as JSON
- Every incoming request is checked against its request contract
- Every served response is checked against its response contract
- Upstream probe calls the real API and compares status code and shape
- Contract checker tests any pasted payload without touching live traffic
- Repeated drift is merged into one event with an occurrence count
- Resolve, reopen, or resolve everything in one click

**Dashboard and metrics**

- 24-hour request volume, error rate, average latency, and open drift
- Hourly sparkline with error highlighting
- Cross-project overview on the home screen

**Accounts**

- Register and sign in with JWT sessions (7-day expiry)
- bcrypt-hashed passwords (12 rounds)
- Every project, endpoint, log, and drift event is scoped to its owner

## Tech stack

| Layer            | Technology                       | Purpose                              |
| ---------------- | -------------------------------- | ------------------------------------ |
| Runtime          | Node.js 18+                      | API server                           |
| HTTP             | Express 4                        | Routing and middleware               |
| Database         | MongoDB + Mongoose 8             | Data models, aggregation, TTL logs   |
| Auth             | JSON Web Tokens, bcryptjs        | Stateless sessions, password hashing |
| Realtime         | Server-Sent Events               | Live traffic stream to the browser   |
| UI               | React 18                         | Component-based interface            |
| Routing (client) | React Router 6                   | Nested layouts and protected routes  |
| Build            | Vite 5                           | Dev server, proxy, production bundle |
| Styling          | Plain CSS with custom properties | No framework, dark instrument theme  |
| Fonts            | IBM Plex Sans, IBM Plex Mono     | Interface and code typography        |

## Quick start

### Prerequisites

- **Node.js 18 or later**
- **MongoDB 6 or later**, either local (`mongod`) or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster

### 1. Install

```bash
git clone https://github.com/ajinkya029/mockforge-mern.git
cd mockforge-mern
npm run install:all
```

### 2. Configure

```bash
cp server/.env.example server/.env
```

Open `server/.env` and set:

- `MONGODB_URI` if you're not using a local database
- `JWT_SECRET` to a long random string

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### 3. Seed demo data

```bash
npm run seed
```

This creates:

| What      | Value                                                            |
| --------- | ---------------------------------------------------------------- |
| Email     | `demo@mockforge.dev`                                             |
| Password  | `demo1234`                                                       |
| Project   | Acme Payments (`acme-payments`)                                  |
| Endpoints | `GET /users`, `GET /users/:id`, `POST /orders`, `POST /payments` |
| Traffic   | About 260 synthetic requests over the last 24 hours              |
| Drift     | Open and resolved examples                                       |

Running the seed again wipes and recreates the demo account.

### 4. Run

```bash
npm run dev
```

- Console: http://localhost:5173
- API: http://localhost:5000
- Health check: http://localhost:5000/api/health

## Using the mock

Hit the mock from any HTTP client:

```bash
# Served from the seeded project
curl http://localhost:5000/mock/acme-payments/users

# Path parameter with templating
curl http://localhost:5000/mock/acme-payments/users/usr_1002

# This body sends qty as a string, so the drift detector flags it
curl -X POST http://localhost:5000/mock/acme-payments/orders \
  -H "Content-Type: application/json" \
  -d '{"customerId":"cus_1","items":[{"sku":"A1","qty":"2"}],"currency":"USD"}'
```

Every mock response includes an `X-MockForge-Drift` header with the number of drift issues found for that request.

## How drift detection works

MockForge uses a small schema dialect. Contracts look like this:

```json
{
  "type": "object",
  "required": ["customerId", "items", "currency"],
  "properties": {
    "customerId": { "type": "string" },
    "items": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["sku", "qty"],
        "properties": {
          "sku": { "type": "string" },
          "qty": { "type": "number" }
        }
      }
    },
    "currency": { "type": "string" }
  }
}
```

Each live value is compared against its contract node. A problem produces one of these drift kinds:

| Kind              | Meaning                                                 | Default severity |
| ----------------- | ------------------------------------------------------- | ---------------- |
| `missing_field`   | A required key is absent                                | High             |
| `type_mismatch`   | The value's type differs from the contract              | High             |
| `status_mismatch` | Upstream returned a different HTTP status than expected | High             |
| `null_violation`  | `null` where a non-nullable value was expected          | Medium           |
| `extra_field`     | A key the contract doesn't know about                   | Low              |

Array items are checked up to the first five elements. Each issue carries a JSON path such as `$.items[0].qty`, so you can locate it in the payload quickly.

Drift is tracked from four sources:

| Source          | When it fires                                                                              |
| --------------- | ------------------------------------------------------------------------------------------ |
| `mock_request`  | A client sends a payload that doesn't match the request contract                           |
| `mock_response` | The mock's own response no longer matches the response contract, for example after an edit |
| `probe`         | The real upstream API differs from the contract (triggered from the editor)                |
| `manual`        | A payload was checked in the contract checker with _Record_ turned on                      |

Learning a contract resolves open drift for that endpoint, so the current shape becomes the new baseline.

## API reference

All routes except `/mock/*`, `/api/health`, and `/api/auth/*` require `Authorization: Bearer <token>`. The live stream accepts `?token=` because the browser's `EventSource` cannot set headers.

### Auth

| Method | Path                 | Body                        | Description                          |
| ------ | -------------------- | --------------------------- | ------------------------------------ |
| `POST` | `/api/auth/register` | `name`, `email`, `password` | Create an account and return a token |
| `POST` | `/api/auth/login`    | `email`, `password`         | Sign in and return a token           |
| `GET`  | `/api/auth/me`       | –                           | Current user                         |

### Projects

| Method   | Path                      | Description                                                 |
| -------- | ------------------------- | ----------------------------------------------------------- |
| `GET`    | `/api/projects`           | List your projects with endpoint counts                     |
| `POST`   | `/api/projects`           | Create a project                                            |
| `GET`    | `/api/projects/overview`  | Dashboard totals and recent drift                           |
| `GET`    | `/api/projects/:id`       | Project details                                             |
| `PATCH`  | `/api/projects/:id`       | Update name, description, delay, failure rate, upstream URL |
| `DELETE` | `/api/projects/:id`       | Delete a project and all its data                           |
| `GET`    | `/api/projects/:id/stats` | 24-hour metrics and hourly series                           |

### Endpoints

| Method   | Path                                 | Description                                             |
| -------- | ------------------------------------ | ------------------------------------------------------- |
| `GET`    | `/api/projects/:projectId/endpoints` | List endpoints                                          |
| `POST`   | `/api/projects/:projectId/endpoints` | Create an endpoint                                      |
| `GET`    | `/api/endpoints/:eid`                | Endpoint details                                        |
| `PATCH`  | `/api/endpoints/:eid`                | Update method, path, responses, contract, enabled state |
| `DELETE` | `/api/endpoints/:eid`                | Delete an endpoint and its history                      |
| `POST`   | `/api/endpoints/:eid/learn`          | Learn the contract from the last sample                 |
| `POST`   | `/api/endpoints/:eid/probe`          | Probe the upstream API and compare                      |

### Traffic and drift

| Method   | Path                                                        | Description                                              |
| -------- | ----------------------------------------------------------- | -------------------------------------------------------- |
| `GET`    | `/api/projects/:projectId/logs`                             | Recent requests (`limit`, `method`, `errors`, `matched`) |
| `DELETE` | `/api/projects/:projectId/logs`                             | Clear request logs                                       |
| `GET`    | `/api/projects/:id/stream`                                  | Live SSE stream                                          |
| `GET`    | `/api/projects/:projectId/drift?status=open\|resolved\|all` | Drift events                                             |
| `POST`   | `/api/projects/:projectId/drift/check`                      | Check a payload against a contract                       |
| `POST`   | `/api/projects/:projectId/drift/resolve-all`                | Resolve every open event                                 |
| `PATCH`  | `/api/drift/:id`                                            | Set status to `open` or `resolved`                       |

### Mock

| Method | Path            | Description                                  |
| ------ | --------------- | -------------------------------------------- |
| `ANY`  | `/mock/:slug/*` | Serves the matching endpoint for the project |

## Project structure

```
mockforge-mern/
├── package.json                  Root scripts (install, dev, seed, build)
├── README.md
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── index.js              App bootstrap, routing, static hosting
│       ├── seed.js               Demo data generator
│       ├── config/db.js          MongoDB connection
│       ├── models/               User, Project, Endpoint, RequestLog, DriftEvent
│       ├── middleware/           JWT auth, error handler
│       ├── routes/               auth, projects, endpoints, logs, drift, stream, mock
│       ├── services/
│       │   ├── schema.js         Schema inference and drift detection
│       │   ├── matcher.js        Route matching with :params
│       │   ├── template.js       Response templating
│       │   ├── driftStore.js     Drift upserts with occurrence counts
│       │   └── realtime.js       SSE client registry
│       └── utils/                Async wrapper, ownership checks
└── client/
    ├── index.html
    ├── vite.config.js            Dev proxy for /api and /mock
    ├── package.json
    └── src/
        ├── main.jsx, App.jsx     Entry point and routes
        ├── api.js                HTTP client and token storage
        ├── auth.jsx              Auth context
        ├── styles.css            Theme
        ├── components/           App shell, UI primitives
        └── pages/                Auth, dashboard, projects, project layout,
                                  endpoints, editor, live traffic, drift, settings
```

## Configuration

Set these in `server/.env`:

| Variable        | Default                               | Description                        |
| --------------- | ------------------------------------- | ---------------------------------- |
| `PORT`          | `5000`                                | API port                           |
| `MONGODB_URI`   | `mongodb://127.0.0.1:27017/mockforge` | MongoDB connection string          |
| `JWT_SECRET`    | _(required)_                          | Secret used to sign session tokens |
| `CLIENT_ORIGIN` | `http://localhost:5173`               | Allowed CORS origin in development |

The client proxies `/api` and `/mock` to `http://localhost:5000`. To point it elsewhere, set `API_TARGET` before starting Vite:

```bash
API_TARGET=http://localhost:4000 npm run dev --prefix client
```

## Scripts

Run from the repository root:

| Command               | Description                                    |
| --------------------- | ---------------------------------------------- |
| `npm run install:all` | Install root, server, and client dependencies  |
| `npm run dev`         | Start the API and the Vite dev server together |
| `npm run seed`        | Reset and seed demo data                       |
| `npm run build`       | Build the client into `client/dist`            |
| `npm start`           | Run the API in production mode                 |

## Production build

```bash
npm run build
npm start
```

When `client/dist` exists, the Express server serves the built client and handles client-side routes. Everything runs on one port (`PORT`, default 5000).

## Security notes

- **Change `JWT_SECRET`** before any deployment. The server refuses to start without it.
- **Mock routes are public by design.** Don't put real secrets or customer data into mock responses.
- **Probe requests go to the upstream URL you configure.** On a shared host, restrict outbound network access so the probe can't reach internal services.
- **Tokens live in `localStorage`.** That's reasonable for a developer tool, but a production deployment should consider httpOnly cookies.
- **Rate limiting is not included.** Add it in front of `/api/auth` and `/mock` before exposing the server to the internet.
- Request logs expire automatically after 7 days through a MongoDB TTL index.

## Future Improvements

- Rate limiting on auth routes
- OpenAPI import and export for contracts
- Shared pub/sub for SSE when running multiple API instances
- Per-endpoint latency percentiles
- Webhook notifications when new drift appears
- Dark and light themes

## Contributing

1. Fork the repository and create a feature branch.
2. Run `npm run install:all` and `npm run seed`.
3. Make your change and check that `npm run build` passes.
4. Open a pull request describing the change and how you tested it.

## License

MIT. See `LICENSE` for details.

## 👨‍💻 Author

**Ajinkya Dhatrak**

GitHub: [@ajinkya029](https://github.com/ajinkya029)

---

<p align="center">Built with the MERN stack.</p>
