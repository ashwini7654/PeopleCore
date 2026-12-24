from datetime import date
from decimal import Decimal
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, model_validator


class AllowanceInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    amount: Decimal = Field(..., ge=Decimal("0"))


class DeductionInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    kind: Literal["fixed", "percentage"] = "fixed"
    value: Decimal = Field(..., ge=Decimal("0"))
    base_on: Literal["gross", "base"] = "gross"


class PayrollCalculationRequest(BaseModel):
    employee_id: str = Field(..., min_length=1, max_length=64)
    employee_name: str = Field(..., min_length=1, max_length=120)
    period_label: str = Field(..., min_length=1, max_length=64)
    period_start: date
    period_end: date
    currency: str = Field(default="USD", min_length=3, max_length=3)
    base_salary: Decimal = Field(..., ge=Decimal("0"))
    working_days: int = Field(default=22, gt=0, le=31)
    hours_per_day: Decimal = Field(default=Decimal("8"), gt=Decimal("0"), le=Decimal("24"))
    overtime_hours: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    overtime_multiplier: Decimal = Field(default=Decimal("1.5"), ge=Decimal("1.0"))
    unpaid_leave_days: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    allowances: List[AllowanceInput] = Field(default_factory=list)
    tax_rate_percent: Decimal = Field(default=Decimal("0"), ge=Decimal("0"), le=Decimal("100"))
    pf_rate_percent: Decimal = Field(default=Decimal("0"), ge=Decimal("0"), le=Decimal("100"))
    insurance_amount: Decimal = Field(default=Decimal("0"), ge=Decimal("0"))
    custom_deductions: List[DeductionInput] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_dates_and_leave(self) -> "PayrollCalculationRequest":
        if self.period_end < self.period_start:
            raise ValueError("period_end must be on or after period_start")
        if self.unpaid_leave_days > Decimal(self.working_days):
            raise ValueError("unpaid_leave_days cannot exceed working_days")
        return self


class PayslipLineItem(BaseModel):
    label: str
    category: Literal["earning", "deduction", "tax"]
    amount: Decimal


class PayslipBreakdown(BaseModel):
    employee_id: str
    employee_name: str
    period_label: str
    currency: str
    base_salary: Decimal
    total_allowances: Decimal
    overtime_pay: Decimal
    unpaid_leave_deduction: Decimal
    gross_pay: Decimal
    total_deductions: Decimal
    net_pay: Decimal
    line_items: List[PayslipLineItem]
    checksum: str


class BatchPayrollRequest(BaseModel):
    run_id: str = Field(..., min_length=1, max_length=64)
    items: List[PayrollCalculationRequest] = Field(..., min_length=1)


class BatchPayrollResponse(BaseModel):
    run_id: str
    employee_count: int
    total_gross: Decimal
    total_deductions: Decimal
    total_net: Decimal
    payslips: List[PayslipBreakdown]


class PipelineRunRequest(BaseModel):
    dataset_path: Optional[str] = None
    chunk_size: int = Field(default=300, ge=50, le=2000)
    chunk_overlap: int = Field(default=40, ge=0, le=500)
    simulate_transient_failures: int = Field(default=0, ge=0, le=5)
    max_retries: int = Field(default=2, ge=0, le=5)


class ProcessedChunk(BaseModel):
    chunk_id: str
    source_id: str
    title: str
    category: str
    allowed_roles: List[str]
    content_hash: str
    chunk_index: int
    text: str
    embedding: List[float]


class PipelineRunResponse(BaseModel):
    dataset_version: str
    total_read: int
    valid_processed: int
    skipped_malformed: int
    skipped_empty: int
    deduplicated: int
    chunks_created: int
    retries_executed: int
    failed_after_retries: int
    metadata: Dict[str, str]
    chunks: List[ProcessedChunk]
