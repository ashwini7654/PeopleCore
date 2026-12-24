# PeopleCore Governance & Branch Protection Policy

## 1. Protected Branches

- **`main`**: Production-ready branch. Direct pushes are disabled. All changes must arrive via pull request from `dev` or a release branch with:
  - At least **2 peer approvals** (including `CODEOWNERS` sign-off for sensitive paths).
  - Passing CI checks (`build`, `typecheck`, `test`, `eval:ai`, and `docker compose config`).
  - Linear history (squash or rebase merge) and signed commits recommended.
- **`dev`**: Active integration branch. Requires at least **1 peer approval** (`CODEOWNERS` required for `apps/payroll/**`, `infra/migrations/**`, `apps/api/src/lib/security/**`, and `apps/api/src/services/ai/**`).

## 2. Payroll & Migration Review Policy

- **Payroll Engine**: Any change to `apps/payroll/**` must preserve `decimal.Decimal` arithmetic with `ROUND_HALF_UP` quantization and pass the batch benchmark with zero drift.
- **Database Migrations**: Migrations in `infra/migrations/` are immutable once applied (`V1__`, `V2__`, ...). Never edit an already-released migration; add a new versioned migration file instead.

## 3. Release-Note & Changelog Conventions

- Follow Semantic Versioning (`MAJOR.MINOR.PATCH`) and Keep a Changelog format in `CHANGELOG.md`.
- Group entries under `Added`, `Changed`, `Fixed`, and `Security`.
- Never include credentials, internal hostnames, or private customer identifiers in release notes.
