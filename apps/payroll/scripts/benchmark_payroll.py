import sys
import time
from datetime import date
from decimal import Decimal
from pathlib import Path

# Allow running directly from repo root or apps/payroll
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.models.schemas import AllowanceInput, BatchPayrollRequest, PayrollCalculationRequest
from app.services.payroll_engine import calculate_batch_payroll


def run_benchmark(batch_size: int = 500) -> None:
    items = [
        PayrollCalculationRequest(
            employee_id=f"PC-{1000 + i}",
            employee_name=f"Synthetic Employee {i}",
            period_label="December 2026",
            period_start=date(2026, 12, 1),
            period_end=date(2026, 12, 31),
            base_salary=Decimal("8500.33"),
            working_days=22,
            overtime_hours=Decimal("4.5"),
            overtime_multiplier=Decimal("1.5"),
            unpaid_leave_days=Decimal("1"),
            allowances=[
                AllowanceInput(name="Housing", amount=Decimal("500.00")),
                AllowanceInput(name="Transport", amount=Decimal("150.25")),
            ],
            tax_rate_percent=Decimal("18.5"),
            pf_rate_percent=Decimal("5.0"),
            insurance_amount=Decimal("220.00"),
        )
        for i in range(batch_size)
    ]

    batch = BatchPayrollRequest(run_id="bench-2026-12", items=items)
    started = time.perf_counter()
    result = calculate_batch_payroll(batch)
    elapsed_ms = (time.perf_counter() - started) * 1000

    # Verify exact Decimal aggregation (sum of individual payslips == batch total)
    sum_net = sum((s.net_pay for s in result.payslips), Decimal("0.00"))
    assert sum_net == result.total_net, f"Drift detected: {sum_net} != {result.total_net}"

    print(
        f"Benchmark completed: {result.employee_count} payslips in {elapsed_ms:.2f} ms | "
        f"Total Net: {result.total_net} USD | Zero Decimal drift verified."
    )


if __name__ == "__main__":
    run_benchmark()
