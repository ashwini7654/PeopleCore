from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


class HeadcountResponse(BaseModel):
    total_employees: int
    active_employees: int
    on_leave_employees: int
    exited_employees: int
    by_department: Dict[str, int]
    by_role: Dict[str, int]


class AttendanceAnalyticsResponse(BaseModel):
    department_filter: Optional[str] = None
    period_filter: Optional[str] = None
    total_records: int
    present_count: int
    late_count: int
    absent_count: int
    present_rate_percent: float
    late_rate_percent: float
    absent_rate_percent: float


class LeaveTypeUtilization(BaseModel):
    leave_type: str
    allocated_days: int
    used_days: int
    utilization_percent: float


class LeaveUtilizationResponse(BaseModel):
    department_filter: Optional[str] = None
    total_allocated_days: int
    total_used_days: int
    overall_utilization_percent: float
    by_leave_type: List[LeaveTypeUtilization]


class MonthlyTrendPoint(BaseModel):
    period: str
    starting_headcount: int
    ending_headcount: int
    hires: int
    exits: int
    hiring_rate_percent: float
    attrition_rate_percent: float


class TrendsResponse(BaseModel):
    formulas: Dict[str, str]
    trends: List[MonthlyTrendPoint]


class EvidenceCitation(BaseModel):
    source_id: str
    title: str
    section: str
    excerpt: str


class AIQueryRequest(BaseModel):
    user_id: str = Field(..., min_length=1, max_length=64)
    role: Literal["employee", "manager", "hr_officer", "payroll_specialist", "administrator"] = "employee"
    question: str = Field(..., min_length=2, max_length=1000)
    simulate_failure: bool = False
    simulate_timeout: bool = False


class AIQueryResponse(BaseModel):
    answer: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    evidence: List[EvidenceCitation]
    is_verified_fact: bool = False
    provider: str
    latency_ms: float
    fallback_used: bool
    correlation_id: str
    tokens_used: int
