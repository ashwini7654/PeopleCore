# PeopleCore Payroll Engine & Knowledge Pipeline (`apps/payroll`)

Python FastAPI service providing **exact `decimal.Decimal` payroll calculations** and a **reproducible AI knowledge ingestion pipeline**.

## Architecture

- `app/main.py` — FastAPI application (`/health`, `/ready`, `/api/v1/payroll/*`, `/api/v1/pipeline/run`).
- `app/models/schemas.py` — Pydantic v2 schemas enforcing non-negative monetary values, valid period dates, and strict typing.
- `app/services/payroll_engine.py` — `Decimal` payroll engine using `ROUND_HALF_UP` to 2 decimal places (`Decimal("0.01")`) and deterministic SHA-256 payslip checksums.
- `app/pipeline/knowledge_pipeline.py` — Versioned JSON loader, Pydantic validator, whitespace normalizer, SHA-256 deduplicator, text chunker, deterministic embedding generator, and bounded retry handler.
- `app/data/hr_knowledge_v1.json` — Versioned synthetic HR policy dataset.
- `scripts/benchmark_payroll.py` — Batch throughput & zero-drift verification script.

## Payroll Formulas & Rounding Rules

- All monetary values, rates, and totals use `decimal.Decimal` and are quantized to `0.01` with `ROUND_HALF_UP`.
- `daily_rate = base_salary / working_days`
- `hourly_rate = daily_rate / hours_per_day`
- `overtime_pay = quantize(hourly_rate * overtime_hours * overtime_multiplier)`
- `unpaid_leave_deduction = quantize(daily_rate * unpaid_leave_days)`
- `gross_pay = quantize(max(0.00, base_salary + total_allowances + overtime_pay - unpaid_leave_deduction))`
- `net_pay = quantize(max(0.00, gross_pay - total_deductions))`

## Knowledge Pipeline Provenance & Limitations

- Reads versioned synthetic records from `app/data/hr_knowledge_v1.json` (`hr-knowledge-v1.0.0`).
- Skips malformed/empty records, deduplicates identical normalized content via SHA-256, and retries transient failures up to `max_retries`.
- Uses deterministic 64-dim normalized hash embeddings for local reproducibility; swap with an external embedding provider in production.

## Setup, Benchmark & Tests

```bash
# Activate virtual environment (or create one with python -m venv .venv)
.venv\Scripts\activate
pip install -r requirements.txt

# Run FastAPI server
uvicorn app.main:app --port 8001 --reload

# Run pytest suite
pytest

# Run batch benchmark
python scripts/benchmark_payroll.py
```
