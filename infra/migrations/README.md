# PeopleCore Database Migrations & ER Summary

This directory contains versioned PostgreSQL migrations for **PeopleCore**.

## Migration Files

1. **`V1__core_hrms_schema.sql`**
   - **Identity & Multi-Tenancy**: `tenants`, `roles`, `users`, `refresh_tokens` (supports token revocation via `is_revoked`).
   - **Organization & Lifecycle**: `departments`, `employees` (self-referencing `manager_id` reporting line), `onboarding_tasks`.
   - **Time & Attendance**: `shifts` (`is_overnight`, `timezone`), `attendance_events` (unique `(tenant_id, idempotency_key)`).
   - **Leave Management**: `leave_types`, `leave_balances` (`CHECK (balance_days >= 0)`), `leave_requests` (`CHECK (end_date >= start_date)`).
   - **Payroll & Compensation**: `salary_components`, `employee_salaries`, `payroll_periods`, `payroll_runs` (`UNIQUE (tenant_id, period_id)` + `idempotency_key`), `payroll_run_items`, `deductions`, `payslips`.
   - **Performance, Documents & Compliance**: `performance_reviews`, `documents` (`allowed_roles`, `is_deleted`), and append-only `audit_logs`.

2. **`V2__ai_rag_pgvector.sql`**
   - Enables the `vector` (`pgvector`) extension.
   - Creates `ai_documents` and `ai_document_chunks` with `embedding vector(1536)`, `content_hash`, `allowed_roles`, `retention_until`, `is_revoked`, and `deleted_at`.
   - Adds an HNSW cosine similarity index (`idx_ai_chunks_embedding_hnsw`), active-record B-tree index, and GIN index on `allowed_roles`.

## Applying Migrations Locally

```bash
psql "$DATABASE_URL" -f infra/migrations/V1__core_hrms_schema.sql
psql "$DATABASE_URL" -f infra/migrations/V2__ai_rag_pgvector.sql
psql "$DATABASE_URL" -f infra/seeds/seed_synthetic.sql
```
