from fastapi.testclient import TestClient

from app.main import app
from app.services.ai_service import ai_service_singleton
from app.services.metrics_service import metrics_store

client = TestClient(app)


def setup_function():
    ai_service_singleton.reset_rate_limits()
    metrics_store.reset()


def test_health_ready_and_metrics():
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    r = client.get("/ready")
    assert r.status_code == 200
    assert r.json()["status"] == "ready"

    m = client.get("/metrics")
    assert m.status_code == 200
    assert m.json()["total_requests"] >= 2


def test_headcount_attendance_leave_and_trends_accuracy():
    hc = client.get("/api/v1/analytics/headcount")
    assert hc.status_code == 200
    hc_data = hc.json()
    assert hc_data["total_employees"] == 10
    assert hc_data["active_employees"] == 8
    assert hc_data["on_leave_employees"] == 1
    assert hc_data["exited_employees"] == 1
    assert hc_data["by_department"]["Engineering"] == 4

    att = client.get("/api/v1/analytics/attendance?department=Engineering&period=2026-11")
    assert att.status_code == 200
    att_data = att.json()
    assert att_data["total_records"] == 3
    assert att_data["present_count"] == 2
    assert att_data["late_count"] == 1
    assert att_data["present_rate_percent"] == 66.67

    lv = client.get("/api/v1/analytics/leave-utilization?department=Engineering")
    assert lv.status_code == 200
    lv_data = lv.json()
    assert lv_data["total_allocated_days"] == 90
    assert lv_data["total_used_days"] == 27
    assert lv_data["overall_utilization_percent"] == 30.0

    tr = client.get("/api/v1/analytics/trends")
    assert tr.status_code == 200
    tr_data = tr.json()
    assert "attrition_rate_percent" in tr_data["formulas"]
    nov = tr_data["trends"][1]
    assert nov["period"] == "2026-11"
    assert nov["ending_headcount"] == 47
    # exits=1, avg=(46+47)/2=46.5 -> (1/46.5)*100 = 2.15
    assert nov["attrition_rate_percent"] == 2.15


def test_invalid_filters_rejected():
    bad_dept = client.get("/api/v1/analytics/headcount?department=UnknownDept")
    assert bad_dept.status_code == 400

    bad_period = client.get("/api/v1/analytics/attendance?period=12-2026")
    assert bad_period.status_code == 400


def test_ai_grounded_query_with_evidence():
    res = client.post(
        "/api/v1/ai/query",
        json={
            "user_id": "emp-101",
            "role": "employee",
            "question": "What is the annual leave entitlement?",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["is_verified_fact"] is False
    assert data["fallback_used"] is False
    assert data["provider"] == "peoplecore-mock-v1"
    assert len(data["evidence"]) >= 1
    assert data["evidence"][0]["source_id"] == "leave-policy-3.1"


def test_ai_provider_failure_and_timeout_fallback():
    fail_res = client.post(
        "/api/v1/ai/query",
        json={
            "user_id": "emp-102",
            "role": "manager",
            "question": "How is attrition rate calculated?",
            "simulate_failure": True,
        },
    )
    assert fail_res.status_code == 200
    fail_data = fail_res.json()
    assert fail_data["fallback_used"] is True
    assert fail_data["provider"] == "peoplecore-mock-v1"
    assert fail_data["is_verified_fact"] is False

    timeout_res = client.post(
        "/api/v1/ai/query",
        json={
            "user_id": "emp-102",
            "role": "manager",
            "question": "When is payroll processed?",
            "simulate_timeout": True,
        },
    )
    assert timeout_res.status_code == 200
    assert timeout_res.json()["fallback_used"] is True

    m = client.get("/metrics").json()
    assert m["ai_fallback_count"] == 2


def test_ai_rate_limiting():
    for _ in range(15):
        ok = client.post(
            "/api/v1/ai/query",
            json={
                "user_id": "rate-user",
                "role": "employee",
                "question": "Check leave policy",
            },
        )
        assert ok.status_code == 200

    limited = client.post(
        "/api/v1/ai/query",
        json={
            "user_id": "rate-user",
            "role": "employee",
            "question": "Check leave policy",
        },
    )
    assert limited.status_code == 429
