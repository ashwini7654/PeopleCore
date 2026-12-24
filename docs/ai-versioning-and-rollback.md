# AI Prompt, Agent & Tool Versioning and Rollback Guide

## 1. Version Registry

| Artifact | Version ID | Owner | Change Rationale |
| --- | --- | --- | --- |
| Handbook Assistant Prompt | `handbook-assistant-v1.0.0` | `@peoplecore/ai-platform` | Initial policy-grounded JSON response prompt with strict role awareness and citation requirement. |
| Leave Approval Workflow | `leave-workflow-v1.0.0` | `@peoplecore/ai-platform` | Bounded 8-node state machine with mandatory `AWAIT_HUMAN_APPROVAL` gate and idempotent commit. |
| MCP Tool Registry | `mcp-registry-v1.0.0` | `@peoplecore/security` | 3 read tools + 2 write tools with Zod I/O validation, role allowlists, and `humanApproved` gate. |
| Golden Eval Suite | `golden-prompts-v1.0.0` | `@peoplecore/ai-platform` | Deterministic offline evaluation covering HR Q&A, salary refusal, prompt injection, and fallback. |

## 2. Representative Before / After Prompt Example

**Before (`v0.9.0-draft`)**:
> "You are an HR assistant. Answer the user's question."

*Limitations*: No role boundary, no structured citation output, and susceptible to returning ungrounded salary guesses.

**After (`handbook-assistant-v1.0.0`)**:
> "You are the PeopleCore AI Assistant, a policy-grounded HRMS helper. Active user role: `{role}`. Answer concisely using PeopleCore handbook policies (leave, payroll, shifts, performance). Always return JSON with keys: `answer` (string) and `sources` (array of `{ title, section, excerpt }`). Never fabricate confidential salary data for other employees."

*Improvements*: Enforces structured JSON output, explicit role context, source citations, and salary confidentiality.

## 3. Rollback Procedure

If a newly deployed prompt, workflow, or tool version causes regressions in `npm run eval:ai` or production telemetry:

1. **Immediate Mitigation (Zero-Deploy)**:
   - Set `AI_ENABLED=false` (and `NEXT_PUBLIC_AI_ENABLED=false`) in the deployment environment and restart `api`/`web` so core HRMS workflows continue unaffected.
2. **Revert Versioned Artifact**:
   - Identify the last known-good version tag or commit in `apps/api/src/services/ai/prompts/` (or `workflows/` / `mcp/`).
   - Restore the previous version file and update `HANDBOOK_PROMPT_VERSION` to the approved version ID.
3. **Verify Before Re-Enabling**:
   - Run `npm run eval:ai` and `npm --workspace=apps/api test` to confirm all golden checks and security tests pass.
   - Re-enable `AI_ENABLED=true` and monitor `/metrics` (`ai_fallback_rate_percent`) and `audit_logs`.
