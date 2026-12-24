import json
import re
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.models.schemas import (
    AttendanceAnalyticsResponse,
    HeadcountResponse,
    LeaveTypeUtilization,
    LeaveUtilizationResponse,
    MonthlyTrendPoint,
    TrendsResponse,
)

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "workforce_synthetic.json"
PERIOD_RE = re.compile(r"^\d{4}-\d{2}$")


def load_workforce_data() -> Dict[str, Any]:
    with DATA_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


def _validate_filters(
    data: Dict[str, Any],
    department: Optional[str] = None,
    period: Optional[str] = None,
) -> None:
    if department and department not in data.get("departments", []):
        raise ValueError(f"Unknown department filter: '{department}'")
    if period and not PERIOD_RE.match(period):
        raise ValueError("Invalid period format. Expected YYYY-MM.")


def get_headcount_analytics(department: Optional[str] = None) -> HeadcountResponse:
    data = load_workforce_data()
    _validate_filters(data, department=department)

    employees = data["employees"]
    if department:
        employees = [e for e in employees if e["department"] == department]

    by_department: Dict[str, int] = {}
    by_role: Dict[str, int] = {}
    active = 0
    on_leave = 0
    exited = 0

    for emp in employees:
        dept = emp["department"]
        role = emp["role"]
        by_department[dept] = by_department.get(dept, 0) + 1
        by_role[role] = by_role.get(role, 0) + 1
        if emp["status"] == "Active":
            active += 1
        elif emp["status"] == "On Leave":
            on_leave += 1
        elif emp["status"] == "Exited":
            exited += 1

    return HeadcountResponse(
        total_employees=len(employees),
        active_employees=active,
        on_leave_employees=on_leave,
        exited_employees=exited,
        by_department=by_department,
        by_role=by_role,
    )


def get_attendance_analytics(
    department: Optional[str] = None,
    period: Optional[str] = None,
) -> AttendanceAnalyticsResponse:
    data = load_workforce_data()
    _validate_filters(data, department=department, period=period)

    records = data["attendance_records"]
    if department:
        records = [r for r in records if r["department"] == department]
    if period:
        records = [r for r in records if r["period"] == period]

    total = len(records)
    present = sum(1 for r in records if r["status"] == "Present")
    late = sum(1 for r in records if r["status"] == "Late")
    absent = sum(1 for r in records if r["status"] == "Absent")

    def pct(count: int) -> float:
        return round((count / total) * 100, 2) if total > 0 else 0.0

    return AttendanceAnalyticsResponse(
        department_filter=department,
        period_filter=period,
        total_records=total,
        present_count=present,
        late_count=late,
        absent_count=absent,
        present_rate_percent=pct(present),
        late_rate_percent=pct(late),
        absent_rate_percent=pct(absent),
    )


def get_leave_utilization(department: Optional[str] = None) -> LeaveUtilizationResponse:
    data = load_workforce_data()
    _validate_filters(data, department=department)

    records = data["leave_records"]
    if department:
        records = [r for r in records if r["department"] == department]

    grouped: Dict[str, Dict[str, int]] = {}
    for rec in records:
        lt = rec["leave_type"]
        if lt not in grouped:
            grouped[lt] = {"allocated": 0, "used": 0}
        grouped[lt]["allocated"] += rec["allocated_days"]
        grouped[lt]["used"] += rec["used_days"]

    by_type: List[LeaveTypeUtilization] = []
    total_allocated = 0
    total_used = 0

    for lt, vals in grouped.items():
        alloc = vals["allocated"]
        used = vals["used"]
        total_allocated += alloc
        total_used += used
        util = round((used / alloc) * 100, 2) if alloc > 0 else 0.0
        by_type.append(
            LeaveTypeUtilization(
                leave_type=lt,
                allocated_days=alloc,
                used_days=used,
                utilization_percent=util,
            )
        )

    overall = round((total_used / total_allocated) * 100, 2) if total_allocated > 0 else 0.0

    return LeaveUtilizationResponse(
        department_filter=department,
        total_allocated_days=total_allocated,
        total_used_days=total_used,
        overall_utilization_percent=overall,
        by_leave_type=by_type,
    )


def get_workforce_trends() -> TrendsResponse:
    data = load_workforce_data()
    points: List[MonthlyTrendPoint] = []

    for row in data["monthly_movements"]:
        start = row["starting_headcount"]
        hires = row["hires"]
        exits = row["exits"]
        ending = start + hires - exits
        avg_headcount = (start + ending) / 2

        hiring_rate = round((hires / start) * 100, 2) if start > 0 else 0.0
        attrition_rate = round((exits / avg_headcount) * 100, 2) if avg_headcount > 0 else 0.0

        points.append(
            MonthlyTrendPoint(
                period=row["period"],
                starting_headcount=start,
                ending_headcount=ending,
                hires=hires,
                exits=exits,
                hiring_rate_percent=hiring_rate,
                attrition_rate_percent=attrition_rate,
            )
        )

    return TrendsResponse(
        formulas={
            "ending_headcount": "starting_headcount + hires - exits",
            "hiring_rate_percent": "(hires / starting_headcount) * 100",
            "attrition_rate_percent": "(exits / ((starting_headcount + ending_headcount) / 2)) * 100",
        },
        trends=points,
    )
