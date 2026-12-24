# PeopleCore AI, Agent & Tool API Guide

## 1. Versioned Prompts, Workflows & Tools

- **Handbook Assistant Prompt**: `handbook-assistant-v1.0.0` (`apps/api/src/services/ai/prompts/handbook-v1.ts`)
- **Stateful Leave Workflow**: `leave-workflow-v1.0.0` (`apps/api/src/services/ai/workflows/leave-workflow.service.ts`)
- **MCP Tool Registry**: `mcp-registry-v1.0.0` (`apps/api/src/services/ai/mcp/tool-registry.service.ts`)

## 2. Model & Provider Configuration

Configured via environment variables (no secrets in source control):
- `AI_ENABLED` (`true` / `false`): Disabling AI returns `503 SERVICE_UNAVAILABLE` gracefully without impacting core HRMS APIs.
- `AI_PROVIDER`: `mock` (default deterministic offline provider) or `openai` (OpenAI-compatible endpoint).
- `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (`gpt-4o-mini`), `AI_TIMEOUT_MS` (`8000`), `AI_MAX_TOKENS` (`500`), `AI_MAX_RETRIES` (`2`).
- `AI_RATE_LIMIT_MAX` (`20` requests per 60s per user on `/api/v1/ai/*`).

## 3. Retrieval, Grounding & Data Retention

- **Retrieval Sources**: `ai_documents` and `ai_document_chunks` (`pgvector` `vector(1536)` with HNSW cosine index in `V2__ai_rag_pgvector.sql`).
- **Strict Filtering**: Every query filters by `tenant_id`, `allowed_roles`, `is_revoked = FALSE`, `deleted_at IS NULL`, and `retention_until`.
- **Grounding & Uncertainty**: `apps/analytics` (`POST /api/v1/ai/query`) explicitly returns `is_verified_fact: false` alongside `evidence` citations and `fallback_used`.

## 4. Human-in-the-Loop (HITL) Checkpoints

- **AI Assistant Proposals**: Consequential prompts (e.g., payroll approval, role changes) queue a `Pending` approval (`POST /api/v1/ai/approvals/:id/decision`) audited in `audit_logs`.
- **Stateful Leave Workflow**: Pauses at `AWAIT_HUMAN_APPROVAL` (and `ESCALATED` for `> 5` days) until an authorized manager/HR Officer resumes via `POST /api/v1/workflows/leave/:id/approve`.
- **MCP Write Tools**: Require `humanApproved: true` and `idempotencyKey` on `POST /api/v1/mcp/tools/:name/execute`.

## 5. End-to-End Request & Approval Sequence

```mermaid
sequenceDiagram
    participant U as User
    participant API as Core API & Guardrails
    participant RAG as Retrieval & Planning
    participant MCP as MCP Tool Registry
    participant HITL as Human Approval Gate

    U->>API: User Request (JWT + Prompt / Action)
    API->>API: Prompt Injection Check & PII Redaction
    API->>RAG: Retrieve Role-Scoped Chunks (Filter Indirect Injection)
    RAG->>MCP: Propose Read/Write Tool Call
    MCP->>MCP: Validate Role, Allowlist & Zod Input Schema
    alt Write Tool or Consequential Action
        MCP->>HITL: Pause & Queue Approval (humanApproved / AWAIT_HUMAN_APPROVAL)
        HITL-->>API: Explicit Human Decision + Audit Log
    end
    API-->>U: Sanitized Final Response + Citations
```

## 6. Known Limitations

- Heuristic injection regexes serve as a first-line filter and rely on server-side RBAC, read-only source allowlists, and HITL gates for defense-in-depth.
- When `DATABASE_URL` is unset, checkpoints, rate-limit buckets, and audit logs use in-memory stores.
