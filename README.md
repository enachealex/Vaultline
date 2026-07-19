# Vaultline

A self-hosted, Jira-inspired issue tracking platform with projects, custom workflows, issue types, Kanban/Scrum boards, and drag-and-drop status transitions.

## Production

- **URL / subdomain:** https://vaultline.thejumpvault.com
- Set `CLIENT_URL=https://vaultline.thejumpvault.com` in production so CORS allows the hosted SPA.

## Stack

- **Frontend:** React + TypeScript + Vite + Tailwind CSS + TanStack Query + @dnd-kit
- **Backend:** Node.js + Express + TypeScript + Prisma
- **Database:** PostgreSQL 16

## Prerequisites

- Node.js 20+
- Docker (for PostgreSQL)

## Quick start

### 1. Start PostgreSQL

```bash
docker compose up -d
```

### 2. Configure environment

```bash
cp .env.example server/.env
```

Default `DATABASE_URL`: `postgresql://jira:jira@localhost:5432/vaultline`

### 3. Install dependencies

```bash
npm install
```

### 4. Run migrations and seed

```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 5. Start dev servers

```bash
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000

## Demo accounts

| Email | Password |
|-------|----------|
| demo@vaultline.com | password123 |
| admin@vaultline.com | password123 |

## Features

- User registration and JWT authentication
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
| Auth | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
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

**Seeded API keys** (both target project `DEMO`):

| App name | API key |
|----------|---------|
| `Vaultline Demo` | `dev-api-key-demo` |
| `Vaultline` | `vl_f2d8905a03bfec805ba5a360510ac71854734ee2ffc8fc0e` |

Keys only exist in the database after seed / ensure. Putting a key in a client app is not enough — Vaultline must have a matching active `ApiClient` row.

### Activate keys on an existing (production) host

On the Vaultline server (the process bound to port 4100), with `DATABASE_URL` set:

```bash
# Apply ApiClient schema if needed, then upsert keys onto project DEMO
npm run db:migrate:deploy
npm run db:ensure-api-clients
```

Or, without the script, upsert via SQL (Postgres):

```sql
INSERT INTO "ApiClient" (id, name, "apiKey", "projectId", active, "createdAt")
SELECT
  'api_client_vaultline_001',
  'Vaultline',
  'vl_f2d8905a03bfec805ba5a360510ac71854734ee2ffc8fc0e',
  p.id,
  true,
  NOW()
FROM "Project" p
WHERE p.key = 'DEMO'
ON CONFLICT ("apiKey") DO UPDATE
SET name = EXCLUDED.name,
    "projectId" = EXCLUDED."projectId",
    active = true;
```

Verify:

```bash
curl -s -X POST http://127.0.0.1:4100/api/v1/feedback \
  -H "Content-Type: application/json" \
  -H "X-API-Key: vl_f2d8905a03bfec805ba5a360510ac71854734ee2ffc8fc0e" \
  -d '{"username":"probe","email":"probe@example.com","message":"key check","title":"probe"}'
```

Expect `201` with an issue payload. `401 Invalid or inactive API key` means the row is still missing/inactive.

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
  -H "X-API-Key: vl_f2d8905a03bfec805ba5a360510ac71854734ee2ffc8fc0e" \
  -d "{\"username\":\"jane_doe\",\"email\":\"jane@example.com\",\"message\":\"The save button doesn't work on mobile.\",\"title\":\"Save broken on mobile\"}"
```

Successful responses return `201` with `{ "issue": { "key", "id", "summary", ... } }`. Issue summaries include the submitting app name, e.g. `[Vaultline] Report: Save broken on mobile`.

To add another integration, insert an `ApiClient` row (`name`, `apiKey`, `projectId`, `active`) pointing at the target project. The project must have active **Task** and **Bug** issue types.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start client + server |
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

