import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { config } from "../lib/config";
import { db } from "../repositories/memory-store";
import {
  leaveWorkflowService,
  workflowCheckpointStore,
} from "../services/ai/workflows/leave-workflow.service";
import { clearBankExports } from "../services/integrations/bank-export.service";

const app = createApp();

async function loginAs(email: string, password = "Password123!") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe("Incident & Idempotency Resilience Regression Tests", () => {
  beforeEach(() => {
    db.seed();
    clearBankExports();
    workflowCheckpointStore.clear();
    config.ai.enabled = true;
  });

  it("prevents duplicate bank-file exports on re-execution and preserves identical checksum", async () => {
    const { accessToken } = await loginAs("priya.nair@peoplecore.io");

    const exp1 = await request(app)
      .post("/api/v1/integrations/payroll/bank-export")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        payrollRunId: "pr-2026-12",
        format: "csv",
        idempotencyKey: "incident-exp-2026-12",
      });
    expect(exp1.status).toBe(200);
    expect(exp1.body.data.idempotentReplay).toBe(false);

    const exp2 = await request(app)
      .post("/api/v1/integrations/payroll/bank-export")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        payrollRunId: "pr-2026-12",
        format: "csv",
        idempotencyKey: "incident-exp-2026-12",
      });
    expect(exp2.status).toBe(200);
    expect(exp2.body.data.idempotentReplay).toBe(true);
    expect(exp2.body.data.exportResult.exportId).toBe(
      exp1.body.data.exportResult.exportId
    );
    expect(exp2.body.data.exportResult.checksum).toBe(
      exp1.body.data.exportResult.checksum
    );
  });

  it("keeps core HRMS workflows operational during AI provider outage or disablement", async () => {
    config.ai.enabled = false;
    const { accessToken } = await loginAs("jordan.taylor@peoplecore.io");

    // AI returns graceful 503 fallback
    const aiRes = await request(app)
      .post("/api/v1/ai/assistant")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ prompt: "Check leave policy" });
    expect(aiRes.status).toBe(503);

    // Core HRMS attendance, leave, and payslips continue working normally
    const clockRes = await request(app)
      .post("/api/v1/attendance/clock")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ idempotencyKey: "outage-clock-1", workDate: "2026-12-30", clockTime: "09:00" });
    expect(clockRes.status).toBe(200);

    const leaveRes = await request(app)
      .post("/api/v1/leave")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        type: "Annual",
        startDate: "2027-07-05",
        endDate: "2027-07-06",
        reason: "Summer break during AI outage",
      });
    expect(leaveRes.status).toBe(201);

    const slipRes = await request(app)
      .get("/api/v1/payslips")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(slipRes.status).toBe(200);
    expect(slipRes.body.data.length).toBeGreaterThan(0);
  });

  it("denies unauthorized salary/payroll access and emits audit event", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");

    const runsRes = await request(app)
      .get("/api/v1/payroll/runs")
      .set("Authorization", `Bearer ${empToken}`);
    expect(runsRes.status).toBe(403);

    const peerEmp = await request(app)
      .get("/api/v1/employees/emp-102")
      .set("Authorization", `Bearer ${empToken}`);
    expect(peerEmp.status).toBe(200);
    expect(peerEmp.body.data.salaryMasked).toBe(true);
    expect(peerEmp.body.data.baseSalary).toBeNull();

    expect(
      db.auditLogs.some(
        (l) =>
          l.action === "AUTHORIZATION_DENIED" &&
          l.targetEntity.includes("/api/v1/payroll/runs")
      )
    ).toBe(true);
  });

  it("enforces bounded workflow steps and idempotent duplicate resume safety", async () => {
    const wf = leaveWorkflowService.startWorkflow({
      employeeId: "emp-101",
      employeeName: "Jordan Taylor",
      department: "Engineering",
      type: "Annual",
      startDate: "2027-08-02",
      endDate: "2027-08-03",
      reason: "Resilience check",
    });
    expect(wf.stepCount).toBeLessThanOrEqual(wf.maxSteps);
    expect(wf.currentNode).toBe("AWAIT_HUMAN_APPROVAL");

    const first = leaveWorkflowService.approveOrRejectWorkflow({
      id: wf.id,
      decision: "Approved",
      approverName: "Elena Vance",
      approverRole: "manager",
      idempotencyKey: "resilience-resume-1",
    });
    expect(first.idempotentReplay).toBe(false);
    expect(first.workflow.committed).toBe(true);

    const duplicate = leaveWorkflowService.approveOrRejectWorkflow({
      id: wf.id,
      decision: "Approved",
      approverName: "Elena Vance",
      approverRole: "manager",
      idempotencyKey: "resilience-resume-1",
    });
    expect(duplicate.idempotentReplay).toBe(true);
    expect(duplicate.workflow.stepCount).toBe(first.workflow.stepCount);
  });
});
