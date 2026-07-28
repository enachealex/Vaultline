# Vaultline

A self-hosted, Jira-inspired issue tracking platform with projects, custom workflows, issue types, Kanban/Scrum boards, and drag-and-drop status transitions.

## Production

- **URL / subdomain:** https://vaultline.thejumpvault.com
- Set `CLIENT_URL=https://vaultline.thejumpvault.com` in production so CORS allows the hosted SPA.
- Set `APP_URL=https://vaultline.thejumpvault.com` so invitation links use the production subdomain.
- Configure the SMTP variables described below before inviting production users.
- For PostgreSQL, run `npm run db:generate:postgresql` and `npm run db:push:postgresql` before seeding and building.

## Stack

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + TanStack Query + @dnd-kit
- **Backend:** Node.js + Express + TypeScript + Prisma
- **Database:** SQLite for local development; PostgreSQL 16 in production

## Prerequisites

- Node.js 20+
- Docker (optional, for a local PostgreSQL instance)

## Quick start

### 1. Configure environment

```bash
cp .env.example server/.env
```

Default `DATABASE_URL`: `file:./dev.db`

### 2. Install dependencies

```bash
npm install
```

### 3. Sync the local schema and seed

```bash
npm run db:generate
npm run db:push
npm run db:seed
```

`db:push` applies additive Prisma schema changes to an existing local database without deleting its data.

### 4. Start dev servers

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000

## Seeded accounts

| Email | Default local password | Access |
|-------|------------------------|--------|
| demo@vaultline.com | password123 | Regular demo user |
| admin@vaultline.com | password123 | System administrator |

Set `SEED_ADMIN_PASSWORD` before the first production seed to replace the default administrator password. Re-running the seed promotes an existing `admin@vaultline.com` to system administrator without overwriting its password. Demo and system/integration users are explicitly kept non-admin.

## Account provisioning and welcome email

Vaultline has no public registration route or sign-up page. A system administrator opens **Users**, creates the account, and optionally assigns its first project and project role. The account remains inactive until the invited user follows a 72-hour, single-use link and sets a password.

Invitation tokens are random, stored only as SHA-256 hashes, and invalidated when accepted or replaced. Passwords are never sent by email.

Configure email delivery in `server/.env`:

```dotenv
APP_URL="https://vaultline.thejumpvault.com"
SMTP_HOST="smtp.example.com"
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER="smtp-user"
SMTP_PASSWORD=""
SMTP_FROM="Vaultline <no-reply@thejumpvault.com>"
```

`SMTP_USER` and `SMTP_PASSWORD` can both be blank for a trusted relay. If SMTP is unavailable outside production, the admin-only create/invite response includes a preview link and the Users page makes it copyable. Preview links are never returned when `NODE_ENV=production`; configure SMTP and use **Send new invite** instead.

## Features

- Administrator-provisioned users, invitation-based password setup, and JWT login
- Projects with auto-generated workflows, issue types, and boards
- Issues with keys (`DEMO-1`), priorities, assignees, and comments
- Custom issue types per project
- Workflow editor with transition matrix
- Kanban board with drag-and-drop (server-validated transitions)
- Scrum board with backlog and sprints
- Project settings: members, types, workflows

## API overview

| Area | Routes |
|------|--------|
| Auth | `POST /auth/login`, `GET /auth/me`, `POST /auth/validate-invite`, `POST /auth/accept-invite` |
| System admin | `GET/POST /api/admin/users`, `POST /api/admin/users/:id/invite` |
| Projects | `GET/POST /api/projects`, `GET/PATCH /api/projects/:id` |
| Issues | `GET/POST /api/projects/:id/issues`, `GET/PATCH /api/issues/:key` |
| Boards | `GET /api/projects/:id/boards/:boardId` |
| Workflows | `GET/PUT /api/projects/:id/workflows/:workflowId` |
| Ingest (API key) | `POST /api/v1/feedback`, `POST /api/v1/reports` |

## External feedback & reports API

External apps can submit feedback or bug reports with an API key (no user JWT). Tickets are created on the project linked to the key.

| Endpoint | Issue type |
|----------|------------|
| `POST /api/v1/feedback` | Task |
| `POST /api/v1/reports` | Bug |

**Auth:** send the integration key as `X-API-Key`, or as `Authorization: Bearer <api-key>`.

**Seeded DEMO key:** `dev-api-key-demo` (app name `Vaultline Demo`, project `DEMO`)

**Request body:**

```json
{
  "username": "jane_doe",
  "email": "jane@example.com",
  "message": "The save button doesn't work on mobile.",
  "title": "optional short title"
}
```

- **Summary** includes the submitting app, e.g. `[Vaultline Demo] Feedback: optional short title`
- **Description** includes username, email, and message (HTML)
- **Reporter** is the system user `system@vaultline.com`

### Example: submit feedback

```bash
curl -s -X POST http://localhost:4000/api/v1/feedback \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-demo" \
  -d "{\"username\":\"jane_doe\",\"email\":\"jane@example.com\",\"message\":\"Love the new board view.\",\"title\":\"Board feedback\"}"
```

### Example: submit a report

```bash
curl -s -X POST http://localhost:4000/api/v1/reports \
  -H "Content-Type: application/json" \
  -H "X-API-Key: dev-api-key-demo" \
  -d "{\"username\":\"jane_doe\",\"email\":\"jane@example.com\",\"message\":\"The save button doesn't work on mobile.\",\"title\":\"Save broken on mobile\"}"
```

Successful responses return `201` with `{ "issue": { "key", "id", "summary", ... } }`.

To add another integration, insert an `ApiClient` row (`name`, `apiKey`, `projectId`, `active`) pointing at the target project. The project must have active **Task** and **Bug** issue types.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start client + server |
| `npm run db:push` | Apply the local SQLite schema without resetting data |
| `npm run db:push:postgresql` | Apply the production PostgreSQL schema |
| `npm run db:migrate` | Run Prisma migrations |
| `npm run db:seed` | Seed demo data |
| `npm run test` | Run server tests |

## Project structure

```
├── client/          # React SPA
├── server/          # Express API + Prisma
├── docker-compose.yml
└── package.json     # npm workspaces root
```

