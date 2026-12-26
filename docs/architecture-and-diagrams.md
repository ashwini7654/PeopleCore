# PeopleCore Architecture, ER & Data-Flow Diagrams

This document provides the visual architecture, database entity-relationship (ER), and service data-flow diagrams required by the PeopleCore specification.

## 1. System Architecture Diagram

```mermaid
flowchart LR
  User["Browser (Employee / Manager / HR / Payroll / Admin)"]
  Nginx["Nginx Reverse Proxy (TLS / HTTPS)"]
  Web["Next.js App Router (apps/web :3000)"]
  API["Express Core HRMS & AI API (apps/api :4000)"]
  Payroll["FastAPI Decimal Payroll Engine (apps/payroll :8001)"]
  Analytics["FastAPI Workforce Analytics & AI (apps/analytics :8002)"]
  Worker["Background Job Worker (apps/api worker.ts)"]
  PG[("PostgreSQL 16 + pgvector")]
  Redis[("Redis 7 (Cache & Job Queue)")]

  User --> Nginx
  Nginx --> Web
  Nginx --> API
  Web -->|"REST + JWT"| API
  API -->|"Batch Decimal Calc"| Payroll
  API -->|"Analytics & Retrieval"| Analytics
  API -->|"Transactions & pgvector"| PG
  API -->|"Token Revocation & Jobs"| Redis
  Worker -->|"RPOP peoplecore:jobs"| Redis
  Worker -->|"Audit & Persistence"| PG
```

## 2. Database Entity-Relationship (ER) Diagram

```mermaid
erDiagram
  tenants ||--o{ users : owns
  tenants ||--o{ departments : organizes
  tenants ||--o{ employees : employs
  roles ||--o{ users : assigns
  users ||--o{ refresh_tokens : issues
  departments ||--o{ employees : contains
  employees ||--o{ onboarding_tasks : tracks
  employees ||--o{ attendance_events : logs
  shifts ||--o{ attendance_events : schedules
  employees ||--o{ leave_balances : holds
  leave_types ||--o{ leave_balances : defines
  employees ||--o{ leave_requests : submits
  employees ||--o{ employee_salaries : receives
  salary_components ||--o{ employee_salaries : configures
  payroll_periods ||--o{ payroll_runs : scopes
  payroll_runs ||--o{ payroll_run_items : contains
  payroll_runs ||--o{ payslips : generates
  employees ||--o{ payslips : receives
  employees ||--o{ performance_reviews : completes
  tenants ||--o{ documents : stores
  tenants ||--o{ audit_logs : records
  ai_documents ||--o{ ai_document_chunks : chunks
```

## 3. Service & Data-Flow Diagram (Idempotent Payroll & AI Workflow)

```mermaid
flowchart TD
  Start["HR / Payroll Specialist Triggers POST /api/v1/payroll/runs"]
  Idem{"Idempotency-Key or Period Exists?"}
  ReturnExisting["Return Existing PayrollRun (HTTP 200, No Duplicates)"]
  CallPy["Call FastAPI Payroll Engine (/api/v1/payroll/batch)"]
  FallbackCalc["Deterministic Cent-Based Fallback"]
  Tx["PostgreSQL Transaction: Insert payroll_runs + payslips"]
  Queue["Enqueue bank_export Job in Redis (peoplecore:jobs)"]
  Audit["Record EXECUTED_PAYROLL_RUN in audit_logs"]
  Done["Return Created PayrollRun (HTTP 201)"]

  Start --> Idem
  Idem -->|Yes| ReturnExisting
  Idem -->|No| CallPy
  CallPy -->|"Available"| Tx
  CallPy -->|"Offline"| FallbackCalc
  FallbackCalc --> Tx
  Tx --> Queue
  Queue --> Audit
  Audit --> Done
```
