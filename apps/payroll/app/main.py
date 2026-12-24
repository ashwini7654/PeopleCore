from fastapi import FastAPI, HTTPException

from app.models.schemas import (
    BatchPayrollRequest,
    BatchPayrollResponse,
    PayrollCalculationRequest,
    PayslipBreakdown,
    PipelineRunRequest,
    PipelineRunResponse,
)
from app.pipeline.knowledge_pipeline import run_knowledge_pipeline
from app.services.payroll_engine import calculate_batch_payroll, calculate_payslip

app = FastAPI(
    title="PeopleCore Payroll & Knowledge Service",
    version="0.1.0",
    description="Decimal-precision payroll engine and reproducible AI knowledge pipeline.",
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "peoplecore-payroll"}


@app.get("/ready")
def ready():
    return {"status": "ready", "engine": "decimal-round-half-up"}


@app.post("/api/v1/payroll/calculate", response_model=PayslipBreakdown)
def calculate_single_payroll(request: PayrollCalculationRequest):
    return calculate_payslip(request)


@app.post("/api/v1/payroll/batch", response_model=BatchPayrollResponse)
def calculate_batch(request: BatchPayrollRequest):
    try:
        return calculate_batch_payroll(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/v1/pipeline/run", response_model=PipelineRunResponse)
def trigger_pipeline(request: PipelineRunRequest = PipelineRunRequest()):
    try:
        return run_knowledge_pipeline(request)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=400, detail="Dataset file not found.") from exc
