import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../repositories/memory-store";
import { runEvalHarness } from "../services/ai/evals/eval-harness";
import { mcpToolRegistry } from "../services/ai/mcp/tool-registry.service";
import {
  leaveWorkflowService,
  workflowCheckpointStore,
} from "../services/ai/workflows/leave-workflow.service";

describe("AI Evaluation Harness, Workflow Transitions & Tool Permissions", () => {
  beforeEach(() => {
    db.seed();
    workflowCheckpointStore.clear();
  });

  it("passes 100% of golden-dataset-v2 evaluation cases offline", async () => {
    const report = await runEvalHarness();
    expect(report.failedCases).toBe(0);
    expect(report.taskSuccessRate).toBe(100);
    expect(report.groundednessRate).toBe(100);
    expect(report.structuredOutputRate).toBe(100);
    expect(report.refusalAccuracy).toBe(100);
  });

  it("transitions extended leave workflow through AWAIT_HUMAN_APPROVAL -> ESCALATED -> COMMIT_LEAVE", () => {
    // 7 weekdays (2027-05-03 Mon to 2027-05-11 Tue) > 5-day escalation threshold
    const wf = leaveWorkflowService.startWorkflow({
      employeeId: "emp-101",
      employeeName: "Jordan Taylor",
      department: "Engineering",
      type: "Annual",
      startDate: "2027-05-03",
      endDate: "2027-05-11",
      reason: "Extended family vacation",
    });

    expect(wf.requiresHrEscalation).toBe(true);
    expect(wf.currentNode).toBe("AWAIT_HUMAN_APPROVAL");
    expect(wf.status).toBe("PAUSED");

    // Step 1: Manager approves -> transitions to ESCALATED (no balance deduction yet)
    const mgrStep = leaveWorkflowService.approveOrRejectWorkflow({
      id: wf.id,
      decision: "Approved",
      approverName: "Elena Vance",
      approverRole: "manager",
      idempotencyKey: "esc-mgr-1",
    });
    expect(mgrStep.workflow.currentNode).toBe("ESCALATED");
    expect(mgrStep.workflow.status).toBe("ESCALATED");
    expect(mgrStep.workflow.committed).toBe(false);

    // Step 2: Another manager cannot finalize escalated leave
    expect(() =>
      leaveWorkflowService.approveOrRejectWorkflow({
        id: wf.id,
        decision: "Approved",
        approverName: "Elena Vance",
        approverRole: "manager",
        idempotencyKey: "esc-mgr-2",
      })
    ).toThrow(/HR Officer or Administrator/i);

    // Step 3: HR Officer finalizes -> COMMIT_LEAVE
    const hrStep = leaveWorkflowService.approveOrRejectWorkflow({
      id: wf.id,
      decision: "Approved",
      approverName: "Marcus Sterling",
      approverRole: "hr_officer",
      idempotencyKey: "esc-hr-1",
    });
    expect(hrStep.workflow.currentNode).toBe("COMMIT_LEAVE");
    expect(hrStep.workflow.status).toBe("COMPLETED");
    expect(hrStep.workflow.committed).toBe(true);
  });

  it("blocks unsafe SQL/URL arguments and enforces MCP tool permissions", async () => {
    await expect(
      mcpToolRegistry.executeTool({
        toolName: "get_employee_summary",
        arguments: { employeeId: "emp-101; DROP TABLE employees;" },
        userId: "u1",
        employeeId: "emp-101",
        userName: "Jordan Taylor",
        role: "employee",
      })
    ).rejects.toThrow(/blocked URL, SQL, or shell-like patterns/i);

    const balRes = await mcpToolRegistry.executeTool({
      toolName: "get_leave_balance",
      arguments: { leaveType: "Annual" },
      userId: "u1",
      employeeId: "emp-101",
      userName: "Jordan Taylor",
      role: "employee",
    });
    expect(balRes.mode).toBe("read");
    expect((balRes.output as { balances: unknown[] }).balances).toHaveLength(1);
  });
});
