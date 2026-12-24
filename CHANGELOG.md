# Changelog

All notable changes to **PeopleCore** are documented in this file.

## [0.1.0] - 2026-12-24

### Added
- **Monorepo Scaffolding**: Root workspace configuration, `.gitignore`, and environment template (`.env.example`).
- **Frontend (`apps/web`)**: Next.js App Router HRMS UI with public landing page, Zod-validated auth, collapsible sidebar shell, Dashboard, Employee Directory & Org Tree, Onboarding/Offboarding, Attendance & Overnight Shifts, Leave Management, Tabbed Payroll & Printable Payslips, Performance, Document Vault, Audit Logs, Settings, and AI Assistant drawer.
- **Core API (`apps/api`)**: Express + TypeScript REST API with JWT authentication, refresh token rotation, 5-role RBAC, Attendance & Shift Engine, Transactional Leave Engine with holiday exclusion & multi-step escalation, Stateful Agentic Leave Workflow, Sandbox Integrations, and MCP-compatible Tool Registry.
- **Payroll Engine (`apps/payroll`)**: Python FastAPI `Decimal` payroll engine (`ROUND_HALF_UP`) and reproducible AI knowledge ingestion pipeline.
- **Workforce Analytics (`apps/analytics`)**: Python FastAPI analytics service with transparent headcount, attendance, leave, and attrition formulas plus resilient AI query fallback.
- **Database & Containers (`infra/`)**: PostgreSQL `V1` core HRMS schema, `V2` `pgvector` RAG schema, synthetic seeds, Dockerfiles, and `docker-compose.yml` with network isolation.

### Security
- Server-side field-level salary masking, append-only audit logging, HMAC-SHA256 webhook verification, prompt-injection & PII redaction guardrails, per-user AI rate limiting, and HITL approval gates.
