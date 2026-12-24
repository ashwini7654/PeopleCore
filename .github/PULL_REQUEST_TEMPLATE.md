## Summary

Describe the changes introduced in this pull request and link any relevant issue or specification.

## Governance Checklists

### 1. Payroll Rule Changes (`apps/payroll/**`)
- [ ] All monetary calculations use `decimal.Decimal` (no `float` arithmetic).
- [ ] Rounding uses explicit `ROUND_HALF_UP` to 2 decimal places (`0.01`).
- [ ] Deterministic payslip checksums and batch duplicate checks remain intact.
- [ ] Unit tests and `scripts/benchmark_payroll.py` pass without Decimal drift.

### 2. Database Migration Review (`infra/migrations/**`)
- [ ] Migration is additive/backward-compatible or includes a tested rollback plan.
- [ ] Foreign keys, `CHECK` constraints, `UNIQUE` / `idempotency_key` constraints, and B-tree/HNSW indexes are verified.
- [ ] Seed data (`infra/seeds/`) uses synthetic data only.

### 3. Security & RBAC Impact (`apps/api/src/lib/security/**`)
- [ ] Server-side role checks (`requireRole`) and field-level salary masking are enforced.
- [ ] No secrets, tokens, or raw PII are logged or exposed in error responses.
- [ ] Append-only audit logs are emitted for privileged reads/mutations and `403` denials.

### 4. AI Prompt, Agent & Tool Review (`apps/api/src/services/ai/**`)
- [ ] Prompt/tool version identifier updated (`prompts/*` or `tool-registry.service.ts`).
- [ ] **Behavior & Regression Risk**: Golden evaluation (`npm run eval:ai`) passes with 0 regressions.
- [ ] **Cost & Latency**: Token limits, timeouts, retries, and rate limits are respected.
- [ ] **Security**: Prompt-injection detection, PII redaction, and HITL approval gates verified.
- [ ] **Before / After Example**: Included below if prompt or tool behavior changed.

## Verification

- [ ] `npm --workspace=apps/web run build` & `test`
- [ ] `npm --workspace=apps/api run build` & `test`
- [ ] `npm run eval:ai`
