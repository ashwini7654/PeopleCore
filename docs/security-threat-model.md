# PeopleCore Security & AI Threat Model

This document outlines the security architecture, threat vectors, mitigations, and known limitations for **PeopleCore** across Core HRMS data access and the AI Assistant.

## 1. Core HRMS Threat Vectors & Mitigations

| Threat | Mitigation | Implementation |
| --- | --- | --- |
| **Unauthorized Salary Exposure** | Server-side field-level serializer restricts `baseSalary` and payslip amounts to the record owner, `hr_officer`, `payroll_specialist`, or `administrator`. Unauthorized viewers receive `salaryMasked: true` and `null` figures. | `src/lib/security/access-control.ts` |
| **Privilege Escalation / Horizontal Access** | JWT `access` token verification + `requireRole(...)` middleware on all privileged endpoints (`/payroll/runs`, `/payroll/components`, `/audit-logs`, `/employees/:id/role`). All `403` denials emit an `AUTHORIZATION_DENIED` audit log. | `src/middleware/auth.ts` |
| **Unauthorized Document Access** | `/api/v1/documents` and `/api/v1/documents/:id` enforce `restrictedToRoles` and exclude `isDeleted` / `isRevoked` records, logging `DOCUMENT_ACCESSED` or `AUTHORIZATION_DENIED`. | `src/services/hrms.service.ts` |
| **Token Replay** | Refresh tokens include a unique `jti` and are rotated on use; reused or logged-out tokens are rejected with `401`. | `src/services/auth.service.ts` |
| **Duplicate Payroll Runs / Attendance** | PostgreSQL `UNIQUE (tenant_id, period_id)` and `UNIQUE (tenant_id, idempotency_key)` constraints prevent concurrent duplicate runs or punches. | `infra/migrations/V1__core_hrms_schema.sql` |

## 2. AI Privacy & Security Threat Vectors & Mitigations

| Threat | Mitigation | Implementation |
| --- | --- | --- |
| **Direct Prompt Injection & System Extraction** | Pattern-based detection blocks instruction overrides (`ignore previous instructions`), system-prompt extraction, and cross-tenant/RBAC bypass queries with `400` and logs `AI_PROMPT_BLOCKED`. | `src/services/ai/security.ts` |
| **Indirect Retrieval Injection** | Retrieved chunks are scanned via `filterSafeChunks(...)` before reaching the LLM; flagged chunks are dropped and logged as `AI_INDIRECT_INJECTION_BLOCKED`. | `src/services/ai/security.ts` |
| **Cross-Tenant / Cross-Role RAG Leakage** | `RetrievalService` enforces mandatory filtering on `tenantId`, `allowedRoles`, `isRevoked`, `deletedAt`, and `retentionUntil`. | `src/services/ai/retrieval.service.ts` |
| **PII & Secret Leakage to External LLMs** | `redactPII(...)` masks emails, phone numbers, SSNs, and API/Bearer tokens before prompts leave the server. | `src/services/ai/security.ts` |
| **Unsafe Output Rendering (XSS)** | `sanitizeAIOutput(...)` strips `<script>` tags, inline event handlers, and `javascript:` URIs. | `src/services/ai/security.ts` |
| **Autonomous Consequential Actions** | `detectConsequentialAction(...)` intercepts payroll approvals, role changes, and bulk leave approvals, queuing a `Pending` Human-in-the-Loop (HITL) approval (`POST /api/v1/ai/approvals/:id/decision`) audited in `audit_logs`. | `src/services/ai/ai.service.ts` |
| **Abuse / Cost Exhaustion** | Per-user sliding-window rate limiter on `/api/v1/ai/*` returns `429 RATE_LIMIT_EXCEEDED`. | `src/middleware/rate-limit.ts` |

## 3. Known Limitations

- **In-Memory Stores in Dev**: Rate-limit buckets, HITL approvals, and audit logs use in-memory structures when `DATABASE_URL` is unset; production deployments should back these with Redis and PostgreSQL (`V1`/`V2` migrations).
- **Heuristic Injection Detection**: Regex-based prompt-injection detection catches common override patterns and should be paired with strict server-side RBAC, read-only tool allowlists, and HITL gates as defense-in-depth.
