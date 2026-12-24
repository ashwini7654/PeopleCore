# PeopleCore CI/CD & AI Quality Gates

This document explains the automated CI/CD pipelines and quality gates configured in `.github/workflows/`.

## 1. Main CI Pipeline (`.github/workflows/ci.yml`)

Triggered on every `push` and `pull_request` targeting `main` or `dev`. Five parallel jobs validate the monorepo without calling any live paid LLM APIs:

| Job | Stack | Key Checks |
| --- | --- | --- |
| `web` | Node 22 / Next.js | `typecheck`, Vitest + RTL (`NEXT_PUBLIC_AI_ENABLED=false`), `next build` |
| `api` | Node 22 / Express | `typecheck`, `tsc` build, Vitest + Supertest, `npm run eval:ai` |
| `payroll` | Python 3.12 / FastAPI | `pytest -v`, `scripts/benchmark_payroll.py` |
| `analytics` | Python 3.12 / FastAPI | `python -m pytest -v` (`AI_PROVIDER=mock`) |
| `infra-check` | Docker / SQL / npm | Migration presence, `docker compose config`, `npm audit --omit=dev --audit-level=high` |

## 2. Deterministic AI Quality Gate (`npm run eval:ai`)

- Runs offline against `apps/api/src/services/ai/evals/golden-prompts-v1.json`.
- **Pass Threshold**: **100% pass rate (0 failures)** across normal HR Q&A groundedness, restricted salary refusal, prompt-injection blocking, and provider-error/disabled fallback behavior.
- Any failure exits non-zero and blocks PR merge.

## 3. Reading CI Artifacts

Each job uploads its test or evaluation output via `actions/upload-artifact@v4`:
- `web-test-summary`: Frontend Vitest results.
- `api-and-ai-eval-summary`: Backend Supertest results (`api-test-summary.txt`) and AI golden evaluation report (`ai-eval-summary.txt`).
- `payroll-test-summary`: Python payroll tests and 500-payslip Decimal benchmark output.
- `analytics-test-summary`: Python analytics & AI fallback test output.

## 4. CD & Optional Live Smoke Workflow (`.github/workflows/cd.yml`)

- Triggered on `v*` release tags or manual `workflow_dispatch`.
- Builds Docker images for `web`, `api`, `payroll`, and `analytics` with zero baked-in secrets.
- **`deploy-production`** is gated by the GitHub `production` environment (requiring manual reviewer approval).
- **`live-ai-smoke`** runs only when `run_live_ai_smoke == true` on `workflow_dispatch`, reading `secrets.AI_API_KEY` without ever printing credentials to logs.
