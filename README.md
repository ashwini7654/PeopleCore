# PeopleCore

PeopleCore is an Employee Lifecycle, Attendance, Leave & Payroll Platform (HRMS / Workforce Management) designed as a modular monorepo.

## Tech Stack

- **Frontend (`apps/web`)**: Next.js (App Router), TypeScript, Tailwind CSS
- **Core API (`apps/api`)**: Node.js, Express, TypeScript
- **Payroll Engine (`apps/payroll`)**: Python, FastAPI, `Decimal`-based precision calculations
- **Analytics & AI (`apps/analytics`)**: Python, FastAPI, workforce analytics & AI insights (with mock fallback)
- **Data & Infra (`infra/migrations`)**: PostgreSQL, Redis

## Folder Structure

```text
.
├── apps/
│   ├── web/         # Next.js App Router frontend
│   ├── api/         # Node.js + Express core HRMS API
│   ├── payroll/     # Python FastAPI Decimal payroll engine
│   └── analytics/   # Python FastAPI workforce analytics & AI service
├── infra/
│   └── migrations/  # Database schema migrations
├── docs/            # Architecture & domain documentation
├── .env.example     # Environment variable placeholders
├── .gitignore
└── package.json     # Root npm workspaces configuration
```

## Local Setup

> Placeholder — service-specific setup instructions will be added as each module is scaffolded.

1. Copy `.env.example` to `.env` and fill in local values.
2. Install JS workspace dependencies from the repository root:
   ```bash
   npm install
   ```
3. Start individual services as they become available.
