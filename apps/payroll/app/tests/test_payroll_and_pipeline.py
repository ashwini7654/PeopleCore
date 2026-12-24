from datetime import date
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from app.services.payroll_engine import quantize_money

client = TestClient(app)


def test_health_and_ready():
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    r = client.get("/ready")
    assert r.status_code == 200
    assert r.json()["status"] == "ready"


def test_standard_payslip_calculation_and_checksum():
    payload = {
        "employee_id": "PC-1042",
        "employee_name": "Jordan Taylor",
        "period_label": "December 2026",
        "period_start": "2026-12-01",
        "period_end": "2026-12-31",
        "base_salary": "10000.00",
        "working_days": 20,
        "allowances": [
            {"name": "Housing", "amount": "500.00"},
            {"name": "Transport", "amount": "200.00"},
        ],
        "tax_rate_percent": "20.0",
        "pf_rate_percent": "5.0",
        "insurance_amount": "150.00",
    }

    res1 = client.post("/api/v1/payroll/calculate", json=payload)
    res2 = client.post("/api/v1/payroll/calculate", json=payload)
    assert res1.status_code == 200
    data = res1.json()

    assert Decimal(data["gross_pay"]) == Decimal("10700.00")
    # Tax: 20% of 10700 = 2140.00; PF: 5% of 10000 = 500.00; Insurance = 150.00 -> 2790.00
    assert Decimal(data["total_deductions"]) == Decimal("2790.00")
    assert Decimal(data["net_pay"]) == Decimal("7910.00")
    assert data["checksum"] == res2.json()["checksum"]


def test_decimal_rounding_round_half_up_no_float_drift():
    assert quantize_money(Decimal("100.005")) == Decimal("100.01")
    assert quantize_money(Decimal("100.004")) == Decimal("100.00")
    assert quantize_money(Decimal("0.10") + Decimal("0.20")) == Decimal("0.30")


def test_overtime_and_unpaid_leave_math():
    payload = {
        "employee_id": "PC-1063",
        "employee_name": "Noah Kim",
        "period_label": "December 2026",
        "period_start": "2026-12-01",
        "period_end": "2026-12-31",
        "base_salary": "8800.00",
        "working_days": 22,
        "hours_per_day": "8",
        "overtime_hours": "4",
        "overtime_multiplier": "1.5",
        "unpaid_leave_days": "1",
    }
    # daily_rate = 8800 / 22 = 400; hourly_rate = 400 / 8 = 50
    # overtime_pay = 50 * 4 * 1.5 = 300.00
    # unpaid_leave_deduction = 400 * 1 = 400.00
    # gross_pay = 8800 + 300 - 400 = 8700.00
    res = client.post("/api/v1/payroll/calculate", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert Decimal(data["overtime_pay"]) == Decimal("300.00")
    assert Decimal(data["unpaid_leave_deduction"]) == Decimal("400.00")
    assert Decimal(data["gross_pay"]) == Decimal("8700.00")


def test_invalid_inputs_rejected():
    bad_salary = {
        "employee_id": "PC-1",
        "employee_name": "Test",
        "period_label": "Dec 2026",
        "period_start": "2026-12-01",
        "period_end": "2026-12-31",
        "base_salary": "-100.00",
    }
    assert client.post("/api/v1/payroll/calculate", json=bad_salary).status_code == 422

    bad_dates = {
        "employee_id": "PC-1",
        "employee_name": "Test",
        "period_label": "Dec 2026",
        "period_start": "2026-12-31",
        "period_end": "2026-12-01",
        "base_salary": "5000.00",
    }
    assert client.post("/api/v1/payroll/calculate", json=bad_dates).status_code == 422


def test_batch_duplicate_employee_detection():
    item = {
        "employee_id": "PC-1042",
        "employee_name": "Jordan Taylor",
        "period_label": "December 2026",
        "period_start": str(date(2026, 12, 1)),
        "period_end": str(date(2026, 12, 31)),
        "base_salary": "5000.00",
    }
    res = client.post(
        "/api/v1/payroll/batch",
        json={"run_id": "run-dup", "items": [item, item]},
    )
    assert res.status_code == 400
    assert "Duplicate employee/period" in res.json()["detail"]


def test_knowledge_pipeline_dedup_malformed_empty_and_retries():
    res = client.post(
        "/api/v1/pipeline/run",
        json={"simulate_transient_failures": 2, "max_retries": 2},
    )
    assert res.status_code == 200
    data = res.json()

    assert data["dataset_version"] == "hr-knowledge-v1.0.0"
    assert data["total_read"] == 6
    assert data["valid_processed"] == 3
    assert data["deduplicated"] == 1
    assert data["skipped_empty"] == 1
    assert data["skipped_malformed"] == 1
    assert data["retries_executed"] == 2
    assert data["failed_after_retries"] == 0
    assert data["chunks_created"] >= 3
