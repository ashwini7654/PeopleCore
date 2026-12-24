# PeopleCore Incident Simulation & Operational Resilience Report

This document details simulated incident scenarios, detection signals, root causes, containment/remediation steps, recovery verification, and preventive regression tests across Core HRMS and AI/Agentic systems.

---

## Core HRMS Incident Scenarios

### 1. Incorrect Pay Totals
- **Detection Signal**: Payroll checksum mismatch against expected batch total; `scripts/benchmark_payroll.py` drift assertion failure or finance reconciliation variance.
- **Root Cause**: Floating-point rounding drift (`float` instead of `decimal.Decimal`) or missing `ROUND_HALF_UP` quantization on intermediate tax/overtime rates.
- **Impact**: Minor cent-level discrepancies across employee net pay and statutory tax withholdings.
- **Containment & Remediation**: Lock pending payroll run (`status: "Locked"` / halt disbursement), re-run calculation via `apps/payroll` (`POST /api/v1/payroll/batch`) using `Decimal("0.01")` `ROUND_HALF_UP`, and compare SHA-256 payslip checksums.
- **Recovery Verification**: Confirm `sum(payslip.net_pay) == batch.total_net` and re-issue bank export preview.
- **Preventive Regression Test**: `apps/payroll/app/tests/test_payroll_edge_cases.py` (`test_decimal_half_up_and_zero_drift_across_large_batch`, `test_correction_recalculation_delta_verification`).

### 2. Duplicate Payroll Execution
- **Detection Signal**: `409 Conflict` / unique constraint violation (`UNIQUE (tenant_id, period_id)`) in PostgreSQL logs or duplicate `idempotencyKey` hits in `bank-export.service.ts`.
- **Root Cause**: Network timeout or operator double-click triggering a retried `POST /api/v1/payroll/runs/:id/approve` or `POST /api/v1/integrations/payroll/bank-export`.
- **Impact**: Risk of duplicate ACH disbursement batch if not guarded by idempotency.
- **Containment & Remediation**: Verify `idempotentReplay: true` returned the original `exportId` and `checksum`; confirm only one `payroll_runs` row exists for the period.
- **Recovery Verification**: Inspect `audit_logs` (`APPROVED_PAYROLL_RUN`, `SANDBOX_BANK_EXPORT_CREATED`) to verify single execution.
- **Preventive Regression Test**: `apps/api/src/__tests__/incident-resilience.test.ts` & `apps/api/src/__tests__/integrations-mcp.test.ts`.

### 3. Attendance Discrepancies (Overnight Shifts & Timezones)
- **Detection Signal**: Negative or truncated shift duration in `attendance_events`, employee correction tickets.
- **Root Cause**: Clock-out time (`06:00`) earlier than clock-in (`22:00`) without midnight rollover (`isOvernight`), or missing `timezone` metadata.
- **Impact**: Under-reported worked hours for SRE/night-watch teams.
- **Containment & Remediation**: Apply `calculateShiftDurationMinutes(..., isOvernight=true)` (+1440 min rollover) and route missed punches through `POST /api/v1/attendance/corrections` -> manager approval (`PATCH /api/v1/attendance/corrections/:id/review`).
- **Recovery Verification**: Confirm `durationMinutes == 480` (`8h 00m`) and `status == "Present"` on approved records.
- **Preventive Regression Test**: `apps/api/src/__tests__/hr-edge-cases.test.ts` & `apps/api/src/__tests__/attendance-leave-workflow.test.ts`.

### 4. Unauthorized Salary Access Attempt
- **Detection Signal**: Spike in `403 FORBIDDEN` responses and `AUTHORIZATION_DENIED` entries in `audit_logs` with `x-request-id` correlation.
- **Root Cause**: Employee or manager attempting to query `/api/v1/payroll/runs`, `/api/v1/documents/doc-5`, or peer salary fields on `/api/v1/employees/:id`.
- **Impact**: Zero data exposure—server-side RBAC (`requireRole`) blocks privileged routes and `serializeEmployeeForViewer` returns `salaryMasked: true`, `baseSalary: null`.
- **Containment & Remediation**: Review `audit_logs` (`GET /api/v1/audit-logs?category=Security`) for actor, role, and target entity; revoke compromised refresh tokens via `POST /api/v1/auth/logout` if account compromise is suspected.
- **Recovery Verification**: Confirm `salaryMasked: true` for unauthorized viewers and `403` status on restricted endpoints.
- **Preventive Regression Test**: `apps/api/src/__tests__/security.test.ts` & `apps/api/src/__tests__/incident-resilience.test.ts`.

### 5. Failed Scheduled Job / Bank Export Timeout
- **Detection Signal**: `503 SERVICE_UNAVAILABLE` in API logs, `SANDBOX_MOCK` adapter timeout alert, or missing `SANDBOX_BANK_EXPORT_CREATED` audit event.
- **Root Cause**: Transient downstream storage/notification timeout or malformed payroll run ID.
- **Impact**: Delayed notification or bank export generation; payroll ledger remains consistent.
- **Containment & Remediation**: Retry safely with the **same `idempotencyKey`** after verifying upstream health (`GET /health`, `GET /ready`); bounded retries in `email-calendar.service.ts` handle transient blips automatically.
- **Recovery Verification**: Confirm `200` response with consistent SHA-256 `checksum`.
- **Preventive Regression Test**: `apps/api/src/__tests__/integrations-mcp.test.ts`.

---

## AI & Agentic Incident Scenarios

### 6. AI Provider Outage / Degraded Retrieval
- **Detection Signal**: `PeopleCoreAIFallbackSpike` alert (`aiFallbackRatePercent > 25%`), `ai_assistant_failed` structured log with `correlationId`, or `503` on `/api/v1/ai/assistant`.
- **Root Cause**: Upstream LLM endpoint outage, expired `AI_API_KEY`, or timeout (`AI_TIMEOUT_MS`).
- **Impact**: AI Assistant degrades to fallback/unavailable state; **core HRMS workflows (leave, attendance, payroll, directory) remain 100% operational**.
- **Containment & Remediation**: Toggle `AI_ENABLED=false` (and `NEXT_PUBLIC_AI_ENABLED=false`) or switch `AI_PROVIDER=mock` in `.env` until upstream recovers.
- **Recovery Verification**: Verify `/api/v1/leave`, `/api/v1/attendance/clock`, and `/api/v1/payslips` continue returning `200`/`201` while AI returns safe `503` fallback.
- **Preventive Regression Test**: `apps/api/src/__tests__/incident-resilience.test.ts` & `apps/analytics/app/tests/test_analytics_and_ai.py`.

### 7. Runaway / Repeated Tool Calls or Prompt Regression
- **Detection Signal**: `ConflictError("Workflow exceeded bounded maxSteps limit")` or `eval:harness` regression failure (`taskSuccessRate < 100%`).
- **Root Cause**: Loops in agent state transitions or unreviewed prompt template edits.
- **Impact**: Elevated latency or blocked workflow execution without any unauthorized balance mutation (thanks to `AWAIT_HUMAN_APPROVAL` gate).
- **Containment & Remediation**: Enforce `maxSteps` (`10`), `NODE_ALLOWED_TOOLS` per-node allowlists, and `humanApproved: true` for write tools; follow `docs/ai-versioning-and-rollback.md` to revert to `handbook-assistant-v1.0.0`.
- **Recovery Verification**: Run `npm run eval:harness` and `npm --workspace=apps/api test` to confirm `100%` pass rate.
- **Preventive Regression Test**: `apps/api/src/__tests__/ai-eval-harness.test.ts` & `apps/api/src/__tests__/incident-resilience.test.ts`.

### 8. Unexpected Token / Cost Spike
- **Detection Signal**: `PeopleCoreDailyTokenBudgetWarning` alert (`peoplecore_ai_tokens_total > 500000`) or `429 RATE_LIMIT_EXCEEDED` surge on `/metrics`.
- **Root Cause**: Automated script or user flooding `/api/v1/ai/assistant` or `/api/v1/ai/query`.
- **Impact**: Elevated upstream LLM token expenditure.
- **Containment & Remediation**: Per-user sliding-window rate limiter (`AI_RATE_LIMIT_MAX`) throttles abusive callers with `429`; lower `AI_MAX_TOKENS` or set `AI_ENABLED=false` during investigation.
- **Recovery Verification**: Confirm `GET /metrics` `aiTokensTotal` stabilizes and `429` blocks excess requests.
- **Preventive Regression Test**: `apps/api/src/__tests__/security.test.ts` (`rate limits excessive AI requests with 429`).
