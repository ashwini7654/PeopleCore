# PeopleCore

**PeopleCore** is a full-stack Employee Lifecycle, Attendance, Leave, Payroll, and Workforce Analytics platform (HRMS / Workforce Management) with role-based access control, precision `Decimal` payroll arithmetic, and policy-grounded AI workflows.

## Prerequisites

- **Node.js** 22+ & npm 10+
- **Python** 3.12+ (with `venv` and `pip`)
- **Docker & Docker Compose** (optional, for full containerized stack with PostgreSQL `pgvector` and Redis)

## Architecture & Folder Structure

```text
.
├── apps/
│   ├── web/         # Next.js App Router + TypeScript + Tailwind CSS frontend (port 3000)
│   ├── api/         # Node.js + Express + TypeScript core HRMS & AI API (port 4000)
│   ├── payroll/     # Python FastAPI Decimal payroll engine & knowledge pipeline (port 8001)
│   └── analytics/   # Python FastAPI workforce analytics & AI retrieval service (port 8002)
├── infra/
│   ├── migrations/  # PostgreSQL V1 core HRMS & V2 pgvector RAG migrations
│   ├── seeds/       # Synthetic SQL seed data
│   ├── nginx/       # Production reverse proxy configuration
│   ├── monitoring/  # Prometheus-style alert rules
│   ├── scripts/     # Database backup & restore verification scripts
│   └── docker-compose.yml / docker-compose.prod.yml
├── docs/            # OpenAPI, Postman, MCP schemas, security, CI/CD & incident runbooks
├── .github/         # CODEOWNERS, PR template, CI & CD workflows
├── .env.example     # Safe environment variable placeholders
├── CHANGELOG.md
└── package.json     # Root npm workspaces & evaluation scripts
```

## Environment Setup

1. Copy `.env.example` to `.env` at the repository root:
   ```bash
   cp .env.example .env
   ```
2. Default configuration runs with `AI_PROVIDER=mock` and `AI_ENABLED=true` so every service, test suite, and evaluation harness runs offline without external API keys.

## Local Run Commands

### Node.js Services (`apps/web` & `apps/api`)
```bash
npm install
npm run dev:api   # http://localhost:4000
npm run dev:web   # http://localhost:3000
```

### Python Services (`apps/payroll` & `apps/analytics`)
```bash
# Payroll Engine (port 8001)
cd apps/payroll
python -m venv .venv && .venv/Scripts/activate   # or source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8001 --reload

# Workforce Analytics (port 8002)
cd apps/analytics
python -m venv .venv && .venv/Scripts/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8002 --reload
```

### Docker Compose (Full Stack)
```bash
# Development stack
docker compose -f infra/docker-compose.yml --env-file .env up --build -d

# Production overlay (Nginx reverse proxy, private backend networks)
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml --env-file .env up -d
```

## Testing & AI Evaluation Commands

```bash
# Frontend build & tests
npm --workspace=apps/web run build
npm --workspace=apps/web test

# Core API build & tests
npm --workspace=apps/api run build
npm --workspace=apps/api test

# Offline AI Golden Evaluations
npm run eval:ai
npm run eval:harness

# Python Payroll & Analytics tests
cd apps/payroll && pytest -v
cd apps/analytics && python -m pytest -v
```

## Documentation & Runbooks

- [Architecture, Database ER & Data-Flow Diagrams](docs/architecture-and-diagrams.md)
- [OpenAPI 3.1 Specification](docs/openapi.yaml)
- [Postman Collection](docs/postman_collection.json)
- [MCP Tool JSON Schemas](docs/mcp-tools-schema.json)
- [AI, Agent & Tool API Guide](docs/ai-api-guide.md)
- [AI Versioning & Rollback Guide](docs/ai-versioning-and-rollback.md)
- [AI Evaluation & Human Review Rubric](docs/ai-evaluation-and-rubric.md)
- [Security & AI Threat Model](docs/security-threat-model.md)
- [Governance & Branch Protection](docs/governance-and-branch-protection.md)
- [CI/CD & AI Quality Gates](docs/ci-cd-and-quality-gates.md)
- [Deployment & Observability Runbook](docs/deployment-and-observability.md)
- [Incident Simulation & Resilience Report](docs/incident-simulation-report.md)

## Known Limitations & Sandbox Mocks

- **In-Memory Fallback**: When `DATABASE_URL` is unset or PostgreSQL is unreachable locally, `apps/api` uses a seeded in-memory repository (`src/repositories/memory-store.ts`) matching the `infra/migrations/` schema.
- **Sandbox Integrations**: Email/calendar notifications, document storage URLs, and bank-file exports operate in `SANDBOX_MOCK` mode and never send real external emails or banking instructions.
- **Offline AI Provider**: Defaults to deterministic mock providers (`AI_PROVIDER=mock`); configure `AI_PROVIDER=openai` and `AI_API_KEY` for live LLM endpoints.
