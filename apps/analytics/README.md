# PeopleCore Workforce Analytics & AI Service (`apps/analytics`)

FastAPI service providing **transparent workforce analytics** and a **resilient AI retrieval & query layer**.

## Architecture

- `app/main.py` — FastAPI routes, correlation-ID middleware, `/health`, `/ready`, and `/metrics`.
- `app/services/analytics_service.py` — Deterministic calculations over `app/data/workforce_synthetic.json`.
- `app/services/ai_service.py` — Async AI query orchestration with `MockAIProvider` fallback, configurable OpenAI-compatible provider, `asyncio.Semaphore` concurrency cap, timeout & retry policy, and per-user rate limiting.
- `app/services/metrics_service.py` — Lightweight JSON metrics for request counts, average latency, fallback frequency, and token usage.

## Calculation Formulas

- **Attendance Rates**: `(status_count / total_records) * 100`
- **Leave Utilization**: `(used_days / allocated_days) * 100`
- **Ending Headcount**: `starting_headcount + hires - exits`
- **Hiring Rate**: `(hires / starting_headcount) * 100`
- **Attrition Rate**: `(exits / ((starting_headcount + ending_headcount) / 2)) * 100`

## AI Fallback & Metrics

- Defaults to `MockAIProvider` (`AI_PROVIDER=mock`) so all workflows run offline without external secrets.
- When `AI_PROVIDER=openai` fails or times out, `AIService` retries up to `max_retries` and falls back gracefully to `MockAIProvider`, setting `fallback_used: true` and `is_verified_fact: false`.
- `GET /metrics` exposes `total_requests`, `avg_latency_ms`, `ai_requests`, `ai_fallback_count`, `ai_fallback_rate_percent`, and `total_tokens_used`.

## Setup & Tests

```bash
.venv\Scripts\activate
pip install -r requirements.txt

# Run FastAPI server
uvicorn app.main:app --port 8002 --reload

# Run pytest suite
python -m pytest -v
```
