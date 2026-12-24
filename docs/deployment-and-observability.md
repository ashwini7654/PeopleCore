# PeopleCore Deployment & Observability Runbook

## 1. HTTPS, DNS & Reverse Proxy (`infra/nginx/nginx.conf`)

- Production traffic enters exclusively through `nginx` (`80`/`443` on `frontend-net`), routing `/` to `web:3000` and `/api/` to `api:4000`.
- Security headers enforced at the proxy: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`.
- Mount your TLS certificates (`fullchain.pem` and `privkey.pem`) into `/etc/nginx/certs` via `TLS_CERTS_DIR` and uncomment the `listen 443 ssl http2` block in `infra/nginx/nginx.conf`.
- `x-request-id` is forwarded on every request for end-to-end log correlation.

## 2. Private Network & Secret Management (`infra/docker-compose.prod.yml`)

- `postgres`, `redis`, `payroll`, and `analytics` run on `backend-net` (`internal: true`) with **no public host port bindings** (`ports: !reset []`).
- Launch production stack:
  ```bash
  docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml --env-file .env up -d
  ```
- Store `JWT_SECRET`, `JWT_REFRESH_SECRET`, `WEBHOOK_SECRET`, `POSTGRES_PASSWORD`, `AI_API_KEY`, and `BACKUP_ENCRYPTION_KEY` in a secrets manager (AWS Secrets Manager, Vault, or GitHub Environment Secrets)—never in source control.

## 3. Backup, Restore & Retention (`infra/scripts/`)

- **Create Backup**:
  ```bash
  DATABASE_URL="postgresql://..." BACKUP_ENCRYPTION_KEY="..." RETENTION_DAYS=14 ./infra/scripts/backup-db.sh
  ```
  Produces a `gzip`-compressed dump (optionally AES-256-CBC encrypted), a `.sha256` checksum, and prunes backups older than `RETENTION_DAYS`.
- **Verify Restore Readiness**:
  ```bash
  BACKUP_ENCRYPTION_KEY="..." ./infra/scripts/restore-verify.sh ./backups/peoplecore_YYYYMMDDTHHMMSSZ.sql.gz.enc
  ```
- **AI & Audit Data Retention**:
  - `ai_document_chunks` support `retention_until` and soft-delete (`deleted_at`) / revocation (`is_revoked`) flags.
  - `audit_logs` are append-only for compliance traceability.

## 4. Observability, Alerts & AI Controls

- **Metrics Endpoints**:
  - `apps/api`: `GET /metrics` exposes `requestCount`, `errorCount`, `avgLatencyMs`, `aiRequestsTotal`, `aiFallbackCount`, `aiFallbackRatePercent`, `aiTokensTotal`, and `toolCalls` (`success`, `blocked`, `error`) without exposing prompt text or PII.
  - `apps/analytics`: `GET /metrics` exposes request counts, latency, fallback rate, and token usage.
- **Alert Thresholds (`infra/monitoring/alerts.yml`)**:
  - API 5xx error rate > `5%` for 5m (`critical`)
  - API p95 latency > `1000ms` for 5m (`warning`)
  - AI fallback rate > `25%` for 5m (`warning`)
  - Daily token budget > `500,000` tokens (`warning`)
  - PostgreSQL readiness failure for 2m (`critical`)
- **AI Feature Flags & Rollback**:
  - Set `AI_ENABLED=false` and `NEXT_PUBLIC_AI_ENABLED=false` to disable AI immediately while keeping all core HRMS workflows operational.
  - Follow `docs/ai-versioning-and-rollback.md` to revert prompt or workflow versions and verify with `npm run eval:harness`.
