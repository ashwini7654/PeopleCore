from datetime import date
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from app.models.schemas import BatchPayrollRequest, PayrollCalculationRequest
from app.services.payroll_engine import calculate_batch_payroll, calculate_payslip, quantize_money

client = TestClient(app)


def test_decimal_half_up_and_zero_drift_across_large_batch():
    # Verify half-up boundary cases
    assert quantize_money(Decimal("0.005")) == Decimal("0.01")
    assert quantize_money(Decimal("0.004")) == Decimal("0.00")
    assert quantize_money(Decimal("123.455")) == Decimal("123.46")

    # 1000 items with repeating fractions: 10000.33 / 21 working days
    items = [
        PayrollCalculationRequest(
            employee_id=f"EMP-{i}",
            employee_name=f"Employee {i}",
            period_label="March 2026",
            period_start=date(2026, 3, 1),
            period_end=date(2026, 3, 31),
            base_salary=Decimal("10000.33"),
            working_days=21,
            tax_rate_percent=Decimal("17.35"),
        )
        for i in range(1000)
    ]
    batch = calculate_batch_payroll(BatchPayrollRequest(run_id="drift-check", items=items))
    sum_net = sum((s.net_pay for s in batch.payslips), Decimal("0.00"))
    assert sum_net == batch.total_net


def test_leap_year_vs_non_leap_year_february_periods():
    # Non-leap year: Feb 2027 (28 days, 20 working days)
    non_leap = PayrollCalculationRequest(
        employee_id="PC-1042",
        employee_name="Jordan Taylor",
        period_label="February 2027",
        period_start=date(2027, 2, 1),
        period_end=date(2027, 2, 28),
        base_salary=Decimal("8000.00"),
        working_days=20,
        unpaid_leave_days=Decimal("1"),
    )
    # Leap year: Feb 2028 (29 days, 21 working days)
    leap = PayrollCalculationRequest(
        employee_id="PC-1042",
        employee_name="Jordan Taylor",
        period_label="February 2028",
        period_start=date(2028, 2, 1),
        period_end=date(2028, 2, 29),
        base_salary=Decimal("8000.00"),
        working_days=21,
        unpaid_leave_days=Decimal("1"),
    )

    slip_non_leap = calculate_payslip(non_leap)
    slip_leap = calculate_payslip(leap)

    # 8000 / 20 = 400.00 vs 8000 / 21 = 380.95
    assert slip_non_leap.unpaid_leave_deduction == Decimal("400.00")
    assert slip_leap.unpaid_leave_deduction == Decimal("380.95")
    assert slip_leap.gross_pay > slip_non_leap.gross_pay


def test_duplicate_payroll_execution_checksum_idempotency():
    payload = {
        "employee_id": "PC-1011",
        "employee_name": "Elena Vance",
        "period_label": "December 2026",
        "period_start": "2026-12-01",
        "period_end": "2026-12-31",
        "base_salary": "15416.67",
        "working_days": 22,
        "tax_rate_percent": "24.0",
    }
    res1 = client.post("/api/v1/payroll/calculate", json=payload)
    res2 = client.post("/api/v1/payroll/calculate", json=payload)
    assert res1.status_code == 200
    assert res2.status_code == 200
    assert res1.json()["checksum"] == res2.json()["checksum"]
    assert res1.json()["net_pay"] == res2.json()["net_pay"]


def test_correction_recalculation_delta_verification():
    original_req = PayrollCalculationRequest(
        employee_id="PC-1063",
        employee_name="Noah Kim",
        period_label="December 2026",
        period_start=date(2026, 12, 1),
        period_end=date(2026, 12, 31),
        base_salary=Decimal("8800.00"),
        working_days=22,
        hours_per_day=Decimal("8"),
        overtime_hours=Decimal("0"),
    )
    adjusted_req = original_req.model_copy(update={"overtime_hours": Decimal("6")})

    orig_slip = calculate_payslip(original_req)
    adj_slip = calculate_payslip(adjusted_req)

    # hourly_rate = 8800 / 22 / 8 = 50; 6 * 1.5 * 50 = 450.00 delta
    delta = adj_slip.gross_pay - orig_slip.gross_pay
    assert delta == Decimal("450.00")
    assert orig_slip.checksum != adj_slip.checksum
