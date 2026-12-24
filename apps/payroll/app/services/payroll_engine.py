import hashlib
import json
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Set, Tuple

from app.models.schemas import (
    BatchPayrollRequest,
    BatchPayrollResponse,
    PayrollCalculationRequest,
    PayslipBreakdown,
    PayslipLineItem,
)

TWO_PLACES = Decimal("0.01")


def quantize_money(amount: Decimal) -> Decimal:
    """Round monetary amount using ROUND_HALF_UP to 2 decimal places."""
    return amount.quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


def compute_payslip_checksum(
    employee_id: str,
    period_label: str,
    gross_pay: Decimal,
    total_allowances: Decimal,
    overtime_pay: Decimal,
    unpaid_leave_deduction: Decimal,
    total_deductions: Decimal,
    net_pay: Decimal,
) -> str:
    payload = {
        "employee_id": employee_id,
        "period_label": period_label,
        "gross_pay": str(gross_pay),
        "total_allowances": str(total_allowances),
        "overtime_pay": str(overtime_pay),
        "unpaid_leave_deduction": str(unpaid_leave_deduction),
        "total_deductions": str(total_deductions),
        "net_pay": str(net_pay),
    }
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def calculate_payslip(req: PayrollCalculationRequest) -> PayslipBreakdown:
    base_salary = quantize_money(req.base_salary)
    daily_rate = base_salary / Decimal(req.working_days)
    hourly_rate = daily_rate / req.hours_per_day

    overtime_pay = quantize_money(hourly_rate * req.overtime_hours * req.overtime_multiplier)
    unpaid_leave_deduction = quantize_money(daily_rate * req.unpaid_leave_days)

    line_items: List[PayslipLineItem] = [
        PayslipLineItem(label="Base Salary", category="earning", amount=base_salary)
    ]

    total_allowances = Decimal("0.00")
    for allowance in req.allowances:
        amt = quantize_money(allowance.amount)
        total_allowances += amt
        line_items.append(
            PayslipLineItem(label=allowance.name, category="earning", amount=amt)
        )
    total_allowances = quantize_money(total_allowances)

    if overtime_pay > Decimal("0.00"):
        line_items.append(
            PayslipLineItem(label="Overtime Pay", category="earning", amount=overtime_pay)
        )

    if unpaid_leave_deduction > Decimal("0.00"):
        line_items.append(
            PayslipLineItem(
                label="Unpaid Leave Adjustment",
                category="deduction",
                amount=unpaid_leave_deduction,
            )
        )

    gross_pay = quantize_money(
        max(
            Decimal("0.00"),
            base_salary + total_allowances + overtime_pay - unpaid_leave_deduction,
        )
    )

    total_deductions = Decimal("0.00")

    if req.tax_rate_percent > Decimal("0"):
        tax_amt = quantize_money((gross_pay * req.tax_rate_percent) / Decimal("100"))
        total_deductions += tax_amt
        line_items.append(
            PayslipLineItem(label="Income Tax", category="tax", amount=tax_amt)
        )

    if req.pf_rate_percent > Decimal("0"):
        pf_amt = quantize_money((base_salary * req.pf_rate_percent) / Decimal("100"))
        total_deductions += pf_amt
        line_items.append(
            PayslipLineItem(label="PF / Retirement", category="deduction", amount=pf_amt)
        )

    if req.insurance_amount > Decimal("0"):
        ins_amt = quantize_money(req.insurance_amount)
        total_deductions += ins_amt
        line_items.append(
            PayslipLineItem(label="Health Insurance", category="deduction", amount=ins_amt)
        )

    for custom in req.custom_deductions:
        if custom.kind == "fixed":
            ded_amt = quantize_money(custom.value)
        else:
            basis = gross_pay if custom.base_on == "gross" else base_salary
            ded_amt = quantize_money((basis * custom.value) / Decimal("100"))
        total_deductions += ded_amt
        line_items.append(
            PayslipLineItem(label=custom.name, category="deduction", amount=ded_amt)
        )

    total_deductions = quantize_money(total_deductions)
    net_pay = quantize_money(max(Decimal("0.00"), gross_pay - total_deductions))

    checksum = compute_payslip_checksum(
        employee_id=req.employee_id,
        period_label=req.period_label,
        gross_pay=gross_pay,
        total_allowances=total_allowances,
        overtime_pay=overtime_pay,
        unpaid_leave_deduction=unpaid_leave_deduction,
        total_deductions=total_deductions,
        net_pay=net_pay,
    )

    return PayslipBreakdown(
        employee_id=req.employee_id,
        employee_name=req.employee_name,
        period_label=req.period_label,
        currency=req.currency.upper(),
        base_salary=base_salary,
        total_allowances=total_allowances,
        overtime_pay=overtime_pay,
        unpaid_leave_deduction=unpaid_leave_deduction,
        gross_pay=gross_pay,
        total_deductions=total_deductions,
        net_pay=net_pay,
        line_items=line_items,
        checksum=checksum,
    )


def calculate_batch_payroll(batch: BatchPayrollRequest) -> BatchPayrollResponse:
    seen: Set[Tuple[str, str]] = set()
    payslips: List[PayslipBreakdown] = []

    total_gross = Decimal("0.00")
    total_deductions = Decimal("0.00")
    total_net = Decimal("0.00")

    for item in batch.items:
        key = (item.employee_id, item.period_label)
        if key in seen:
            raise ValueError(
                f"Duplicate employee/period entry in batch: {item.employee_id} ({item.period_label})"
            )
        seen.add(key)

        slip = calculate_payslip(item)
        payslips.append(slip)
        total_gross += slip.gross_pay
        total_deductions += slip.total_deductions
        total_net += slip.net_pay

    return BatchPayrollResponse(
        run_id=batch.run_id,
        employee_count=len(payslips),
        total_gross=quantize_money(total_gross),
        total_deductions=quantize_money(total_deductions),
        total_net=quantize_money(total_net),
        payslips=payslips,
    )
