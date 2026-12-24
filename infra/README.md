# PeopleCore Infrastructure & Docker Compose Guide

This directory contains the Docker Compose stack, PostgreSQL migrations, and synthetic seed data for **PeopleCore**.

## Architecture & Network Isolation

- **`frontend-net`**: Connects `web` (Next.js, port `3000`) and `api` (Express, port `4000`).
- **`backend-net` (`internal: true`)**: Isolates `postgres` (`pgvector/pgvector:pg16`), `redis` (`redis:7-alpine`), `payroll` (FastAPI, port `8001`), and `analytics` (FastAPI, port `8002`) from public ingress. `api` bridges both networks.

## Running Locally with Docker Compose

1. Copy the root environment template:
   ```bash
   cp .env.example .env
   ```
2. Start the full stack:
   ```bash
   docker compose -f infra/docker-compose.yml --env-file .env up --build -d
   ```
3. Inspect service health checks:
   ```bash
   docker compose -f infra/docker-compose.yml ps
   ```
   Endpoints:
   - Web UI: `http://localhost:3000`
   - Core API: `http://localhost:4000/health`
   - Payroll Engine: `http://localhost:8001/health`
   - Analytics & AI: `http://localhost:8002/health`

## Disabling AI Safely

Set `AI_ENABLED=false` and `NEXT_PUBLIC_AI_ENABLED=false` in `.env` and restart `api` and `web`. Core HRMS workflows (directory, attendance, leave, payroll, documents, audit logs) remain 100% functional while AI endpoints return graceful fallback responses.
