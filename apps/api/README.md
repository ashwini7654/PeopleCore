# PeopleCore API (`apps/api`)

Core HRMS REST API built with **Node.js**, **Express**, **TypeScript**, and **Zod**.

## Architecture

- `src/app.ts` / `src/server.ts` — Express application factory, Helmet, CORS, correlation IDs (`x-request-id`), and graceful shutdown (`SIGTERM`/`SIGINT`).
- `src/routes/` & `src/controllers/` — Versioned `/api/v1` REST endpoints for Auth, HRMS modules, and AI Assistant.
- `src/services/` — Business logic, RBAC enforcement, and provider-agnostic AI service (`src/services/ai/`).
- `src/repositories/` — In-memory seeded repository (`memory-store.ts`) matching the frontend synthetic dataset, structured for drop-in PostgreSQL replacement.
- `src/schemas/` — Zod input validation schemas.
- `src/middleware/` — JWT authentication, `requireRole(...)` RBAC guard, request logging, and global error handler returning `{ success, data, error, requestId, pagination }`.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `API_PORT` | `4000` | HTTP server port |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed frontend origin |
| `JWT_SECRET` | dev fallback | Access token signing secret |
| `JWT_REFRESH_SECRET` | dev fallback | Refresh token signing secret |
| `AI_ENABLED` | `true` | Enable/disable `/api/v1/ai` |
| `AI_PROVIDER` | `mock` | `mock` or `openai` (OpenAI-compatible) |
| `AI_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible base URL |
| `AI_API_KEY` | `""` | Provider API key |
| `AI_MODEL` | `gpt-4o-mini` | Model identifier |

## Scripts

```bash
# Development (hot reload)
npm run dev

# Build TypeScript
npm run build

# Run production server
npm start

# Typecheck
npm run typecheck

# Run Vitest + Supertest suite
npm test
```
