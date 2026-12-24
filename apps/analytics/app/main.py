import time
import uuid
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Request

from app.models.schemas import (
    AIQueryRequest,
    AIQueryResponse,
    AttendanceAnalyticsResponse,
    HeadcountResponse,
    LeaveUtilizationResponse,
    TrendsResponse,
)
from app.services.ai_service import AIService, RateLimitError, get_ai_service
from app.services.analytics_service import (
    get_attendance_analytics,
    get_headcount_analytics,
    get_leave_utilization,
    get_workforce_trends,
)
from app.services.metrics_service import metrics_store

app = FastAPI(
    title="PeopleCore Workforce Analytics & AI Service",
    version="0.1.0",
    description="Transparent workforce analytics and resilient AI retrieval service.",
)


@app.middleware("http")
async def request_metrics_middleware(request: Request, call_next):
    corr_id = request.headers.get("x-correlation-id") or str(uuid.uuid4())
    request.state.correlation_id = corr_id
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
    metrics_store.record_request(request.url.path, elapsed_ms)
    response.headers["x-correlation-id"] = corr_id
    return response


@app.get("/health")
def health():
    return {"status": "ok", "service": "peoplecore-analytics"}


@app.get("/ready")
def ready():
    return {"status": "ready", "dataset": "workforce_synthetic.json"}


@app.get("/metrics")
def metrics():
    return metrics_store.snapshot()


@app.get("/api/v1/analytics/headcount", response_model=HeadcountResponse)
def analytics_headcount(department: Optional[str] = None):
    try:
        return get_headcount_analytics(department=department)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/analytics/attendance", response_model=AttendanceAnalyticsResponse)
def analytics_attendance(
    department: Optional[str] = None,
    period: Optional[str] = None,
):
    try:
        return get_attendance_analytics(department=department, period=period)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/analytics/leave-utilization", response_model=LeaveUtilizationResponse)
def analytics_leave_utilization(department: Optional[str] = None):
    try:
        return get_leave_utilization(department=department)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/v1/analytics/trends", response_model=TrendsResponse)
def analytics_trends():
    return get_workforce_trends()


@app.post("/api/v1/ai/query", response_model=AIQueryResponse)
async def ai_query(
    payload: AIQueryRequest,
    request: Request,
    service: AIService = Depends(get_ai_service),
):
    corr_id = getattr(request.state, "correlation_id", None)
    try:
        return await service.query(payload, correlation_id=corr_id)
    except RateLimitError as exc:
        raise HTTPException(status_code=429, detail=str(exc)) from exc
