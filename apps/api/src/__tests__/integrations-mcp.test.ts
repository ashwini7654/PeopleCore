import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../app";
import { signWebhookPayload } from "../lib/security/webhook";
import { db } from "../repositories/memory-store";
import { clearBankExports } from "../services/integrations/bank-export.service";
import { clearSandboxNotifications } from "../services/integrations/email-calendar.service";

const app = createApp();

async function loginAs(email: string, password = "Password123!") {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
  return res.body.data as { accessToken: string; refreshToken: string };
}

describe("Sandbox Integrations & MCP Tool Registry", () => {
  beforeEach(() => {
    db.seed();
    clearSandboxNotifications();
    clearBankExports();
  });

  it("sends idempotent sandbox email/calendar notifications without duplicates", async () => {
    const { accessToken } = await loginAs("elena.vance@peoplecore.io");

    const first = await request(app)
      .post("/api/v1/integrations/notify")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        recipientEmail: "jordan.taylor@peoplecore.io",
        subject: "Leave Approved",
        body: "Your Annual Leave has been approved.",
        kind: "email",
        idempotencyKey: "notif-key-101",
      });
    expect(first.status).toBe(200);
    expect(first.body.data.idempotentReplay).toBe(false);
    expect(first.body.data.record.mode).toBe("SANDBOX_MOCK");

    const replay = await request(app)
      .post("/api/v1/integrations/notify")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        recipientEmail: "jordan.taylor@peoplecore.io",
        subject: "Leave Approved",
        body: "Your Annual Leave has been approved.",
        kind: "email",
        idempotencyKey: "notif-key-101",
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.record.id).toBe(first.body.data.record.id);
  });

  it("generates reproducible mock bank-file export with SHA-256 checksum", async () => {
    const { accessToken } = await loginAs("priya.nair@peoplecore.io");

    const first = await request(app)
      .post("/api/v1/integrations/payroll/bank-export")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        payrollRunId: "pr-2026-12",
        format: "csv",
        idempotencyKey: "bank-exp-2026-12",
      });
    expect(first.status).toBe(200);
    expect(first.body.data.exportResult.mode).toBe("SANDBOX_MOCK");
    expect(first.body.data.exportResult.checksum).toHaveLength(64);

    const replay = await request(app)
      .post("/api/v1/integrations/payroll/bank-export")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        payrollRunId: "pr-2026-12",
        format: "csv",
        idempotencyKey: "bank-exp-2026-12",
      });
    expect(replay.status).toBe(200);
    expect(replay.body.data.idempotentReplay).toBe(true);
    expect(replay.body.data.exportResult.checksum).toBe(
      first.body.data.exportResult.checksum
    );
  });

  it("verifies HMAC webhook signature and rejects tampered payloads with 401", async () => {
    const payload = { event: "payroll.disbursed", source: "sandbox-bank" };
    const validSig = signWebhookPayload(payload);

    const okRes = await request(app)
      .post("/api/v1/integrations/webhooks/hr-event")
      .set("x-webhook-signature", validSig)
      .send(payload);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.accepted).toBe(true);

    const tamperedRes = await request(app)
      .post("/api/v1/integrations/webhooks/hr-event")
      .set("x-webhook-signature", validSig)
      .send({ event: "payroll.disbursed", source: "tampered-source" });
    expect(tamperedRes.status).toBe(401);
  });

  it("lists MCP tools, executes read tools, and enforces RBAC, humanApproved, and allowlists", async () => {
    const { accessToken: empToken } = await loginAs("jordan.taylor@peoplecore.io");
    const { accessToken: payrollToken } = await loginAs("priya.nair@peoplecore.io");

    // 1. List tools
    const listRes = await request(app)
      .get("/api/v1/mcp/tools")
      .set("Authorization", `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBe(5);

    // 2. Read tool (salary masked for peer)
    const readRes = await request(app)
      .post("/api/v1/mcp/tools/get_employee_summary/execute")
      .set("Authorization", `Bearer ${empToken}`)
      .send({ arguments: { employeeId: "emp-102" } });
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.output.salaryMasked).toBe(true);
    expect(readRes.body.data.output.baseSalary).toBeNull();

    // 3. Unauthorized role rejected (403)
    const unauthRes = await request(app)
      .post("/api/v1/mcp/tools/create_mock_bank_export/execute")
      .set("Authorization", `Bearer ${empToken}`)
      .send({
        arguments: { payrollRunId: "pr-2026-12", format: "csv" },
        humanApproved: true,
        idempotencyKey: "mcp-exp-1",
      });
    expect(unauthRes.status).toBe(403);

    // 4. Write tool rejected without humanApproved: true
    const noApprovalRes = await request(app)
      .post("/api/v1/mcp/tools/create_mock_bank_export/execute")
      .set("Authorization", `Bearer ${payrollToken}`)
      .send({
        arguments: { payrollRunId: "pr-2026-12", format: "csv" },
        humanApproved: false,
        idempotencyKey: "mcp-exp-2",
      });
    expect(noApprovalRes.status).toBe(403);

    // 5. Write tool succeeds with humanApproved: true + idempotencyKey and writes audit log
    const writeOk = await request(app)
      .post("/api/v1/mcp/tools/create_mock_bank_export/execute")
      .set("Authorization", `Bearer ${payrollToken}`)
      .send({
        arguments: { payrollRunId: "pr-2026-12", format: "csv" },
        humanApproved: true,
        idempotencyKey: "mcp-exp-3",
      });
    expect(writeOk.status).toBe(200);
    expect(writeOk.body.data.output.mode).toBe("SANDBOX_MOCK");
    expect(
      db.auditLogs.some((l) => l.action === "MCP_WRITE_TOOL_EXECUTED:create_mock_bank_export")
    ).toBe(true);

    // 6. Unregistered tool blocked
    const unregRes = await request(app)
      .post("/api/v1/mcp/tools/run_shell_command/execute")
      .set("Authorization", `Bearer ${payrollToken}`)
      .send({ arguments: { cmd: "ls" } });
    expect(unregRes.status).toBe(404);
  });
});
