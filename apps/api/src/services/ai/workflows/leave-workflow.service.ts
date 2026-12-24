import crypto from "crypto";
import { ConflictError, ForbiddenError, NotFoundError } from "../../../lib/errors";
import { recordAuditEvent } from "../../../lib/security/access-control";
import { db } from "../../../repositories/memory-store";
import { LeaveRequest, LeaveType, Role } from "../../../types/domain";
import {
  computeEffectiveLeaveDays,
  getOrInitLeaveBalances,
  hasOverlappingLeave,
  LEAVE_ESCALATION_THRESHOLD_DAYS,
  leaveEngineService,
} from "../../leave-engine.service";

export type LeaveWorkflowNode =
  | "VALIDATE_REQUEST"
  | "CHECK_BALANCE_AND_OVERLAP"
  | "CHECK_HOLIDAYS"
  | "ROUTE_APPROVAL"
  | "AWAIT_HUMAN_APPROVAL"
  | "COMMIT_LEAVE"
  | "ESCALATED"
  | "REJECTED";

export interface LeaveWorkflowTraceEntry {
  step: number;
  node: LeaveWorkflowNode;
  toolUsed: string;
  outcome: string;
  timestamp: string;
}

export interface LeaveWorkflowState {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  effectiveDays: number;
  excludedHolidayDates: string[];
  requiresHrEscalation: boolean;
  currentNode: LeaveWorkflowNode;
  status: "PAUSED" | "COMPLETED" | "REJECTED" | "ESCALATED";
  stepCount: number;
  maxSteps: number;
  leaveRequestId?: string;
  committed: boolean;
  commitIdempotencyKeys: string[];
  approvedBy?: string;
  rejectionReason?: string;
  trace: LeaveWorkflowTraceEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowCheckpointStore {
  save(state: LeaveWorkflowState): void;
  get(id: string): LeaveWorkflowState | undefined;
  clear(): void;
}

class InMemoryWorkflowCheckpointStore implements WorkflowCheckpointStore {
  private checkpoints = new Map<string, LeaveWorkflowState>();

  save(state: LeaveWorkflowState): void {
    this.checkpoints.set(state.id, {
      ...state,
      trace: [...state.trace],
      excludedHolidayDates: [...state.excludedHolidayDates],
      commitIdempotencyKeys: [...state.commitIdempotencyKeys],
    });
  }

  get(id: string): LeaveWorkflowState | undefined {
    const found = this.checkpoints.get(id);
    if (!found) return undefined;
    return {
      ...found,
      trace: [...found.trace],
      excludedHolidayDates: [...found.excludedHolidayDates],
      commitIdempotencyKeys: [...found.commitIdempotencyKeys],
    };
  }

  clear(): void {
    this.checkpoints.clear();
  }
}

const NODE_ALLOWED_TOOLS: Record<LeaveWorkflowNode, string[]> = {
  VALIDATE_REQUEST: ["schema_validator"],
  CHECK_BALANCE_AND_OVERLAP: ["leave_balance_reader", "overlap_checker"],
  CHECK_HOLIDAYS: ["holiday_calendar_reader"],
  ROUTE_APPROVAL: ["escalation_policy_router"],
  AWAIT_HUMAN_APPROVAL: ["human_approval_gate"],
  ESCALATED: ["hr_escalation_gate"],
  COMMIT_LEAVE: ["leave_balance_committer"],
  REJECTED: ["rejection_recorder"],
};

export const workflowCheckpointStore: WorkflowCheckpointStore =
  new InMemoryWorkflowCheckpointStore();

function appendTrace(
  state: LeaveWorkflowState,
  node: LeaveWorkflowNode,
  toolUsed: string,
  outcome: string
) {
  if (state.stepCount >= state.maxSteps) {
    throw new ConflictError("Workflow exceeded bounded maxSteps limit.");
  }
  const allowed = NODE_ALLOWED_TOOLS[node];
  if (!allowed.includes(toolUsed)) {
    throw new ForbiddenError(
      `Tool '${toolUsed}' is not allowlisted for workflow node '${node}'.`
    );
  }
  state.stepCount += 1;
  state.currentNode = node;
  state.updatedAt = new Date().toISOString();
  state.trace.push({
    step: state.stepCount,
    node,
    toolUsed,
    outcome,
    timestamp: state.updatedAt,
  });
}

export const leaveWorkflowService = {
  startWorkflow(params: {
    employeeId: string;
    employeeName: string;
    department: string;
    type: LeaveType;
    startDate: string;
    endDate: string;
    reason: string;
  }): LeaveWorkflowState {
    const now = new Date().toISOString();
    const state: LeaveWorkflowState = {
      id: `wf-lv-${crypto.randomUUID().slice(0, 8)}`,
      employeeId: params.employeeId,
      employeeName: params.employeeName,
      department: params.department,
      type: params.type,
      startDate: params.startDate,
      endDate: params.endDate,
      reason: params.reason,
      effectiveDays: 0,
      excludedHolidayDates: [],
      requiresHrEscalation: false,
      currentNode: "VALIDATE_REQUEST",
      status: "PAUSED",
      stepCount: 0,
      maxSteps: 10,
      committed: false,
      commitIdempotencyKeys: [],
      trace: [],
      createdAt: now,
      updatedAt: now,
    };

    // Node 1: VALIDATE_REQUEST
    if (params.endDate < params.startDate) {
      state.status = "REJECTED";
      state.rejectionReason = "End date must be on or after start date.";
      appendTrace(state, "VALIDATE_REQUEST", "schema_validator", "Invalid date range");
      appendTrace(state, "REJECTED", "rejection_recorder", state.rejectionReason);
      workflowCheckpointStore.save(state);
      return state;
    }
    appendTrace(state, "VALIDATE_REQUEST", "schema_validator", "Date range valid");

    // Node 2: CHECK_HOLIDAYS (compute effectiveDays excluding weekends & holidays)
    const { effectiveDays, excludedHolidayDates } = computeEffectiveLeaveDays(
      params.startDate,
      params.endDate
    );
    state.effectiveDays = effectiveDays;
    state.excludedHolidayDates = excludedHolidayDates;

    if (effectiveDays <= 0) {
      state.status = "REJECTED";
      state.rejectionReason = "Range contains only weekends or public holidays.";
      appendTrace(state, "CHECK_HOLIDAYS", "holiday_calendar_reader", "Zero effective days");
      appendTrace(state, "REJECTED", "rejection_recorder", state.rejectionReason);
      workflowCheckpointStore.save(state);
      return state;
    }
    appendTrace(
      state,
      "CHECK_HOLIDAYS",
      "holiday_calendar_reader",
      `Effective days: ${effectiveDays}; excluded holidays: ${excludedHolidayDates.length}`
    );

    // Node 3: CHECK_BALANCE_AND_OVERLAP
    if (hasOverlappingLeave(params.employeeId, params.startDate, params.endDate)) {
      state.status = "REJECTED";
      state.rejectionReason = "Overlaps with existing pending or approved leave.";
      appendTrace(state, "CHECK_BALANCE_AND_OVERLAP", "overlap_checker", "Overlap detected");
      appendTrace(state, "REJECTED", "rejection_recorder", state.rejectionReason);
      workflowCheckpointStore.save(state);
      return state;
    }

    const balances = getOrInitLeaveBalances(params.employeeId);
    const bal = balances.find((b) => b.type === params.type);
    if (!bal || bal.remainingDays < effectiveDays) {
      state.status = "REJECTED";
      state.rejectionReason = `Insufficient ${params.type} leave balance.`;
      appendTrace(
        state,
        "CHECK_BALANCE_AND_OVERLAP",
        "leave_balance_reader",
        "Insufficient balance"
      );
      appendTrace(state, "REJECTED", "rejection_recorder", state.rejectionReason);
      workflowCheckpointStore.save(state);
      return state;
    }
    appendTrace(
      state,
      "CHECK_BALANCE_AND_OVERLAP",
      "leave_balance_reader",
      "No overlap; sufficient balance"
    );

    // Node 4: ROUTE_APPROVAL
    state.requiresHrEscalation = effectiveDays > LEAVE_ESCALATION_THRESHOLD_DAYS;
    const leaveReq: LeaveRequest = {
      id: `lv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: params.employeeId,
      employeeName: params.employeeName,
      department: params.department,
      type: params.type,
      startDate: params.startDate,
      endDate: params.endDate,
      days: effectiveDays,
      excludedHolidayDates,
      reason: params.reason,
      status: "Pending",
      requiresHrEscalation: state.requiresHrEscalation,
      balanceDeducted: false,
      approvalIdempotencyKeys: [],
      submittedAt: now.slice(0, 10),
    };
    db.leaveRequests.unshift(leaveReq);
    state.leaveRequestId = leaveReq.id;

    appendTrace(
      state,
      "ROUTE_APPROVAL",
      "escalation_policy_router",
      state.requiresHrEscalation
        ? "Requires Manager + HR escalation"
        : "Standard Manager approval"
    );

    // Node 5: Pause at AWAIT_HUMAN_APPROVAL (no balance deduction yet!)
    state.status = "PAUSED";
    appendTrace(
      state,
      "AWAIT_HUMAN_APPROVAL",
      "human_approval_gate",
      "Paused awaiting explicit human decision"
    );

    workflowCheckpointStore.save(state);
    return state;
  },

  getWorkflow(id: string): LeaveWorkflowState {
    const state = workflowCheckpointStore.get(id);
    if (!state) {
      throw new NotFoundError("Leave workflow checkpoint not found.");
    }
    return state;
  },

  approveOrRejectWorkflow(params: {
    id: string;
    decision: "Approved" | "Rejected";
    approverName: string;
    approverRole: Role;
    idempotencyKey?: string;
    comment?: string;
  }): { workflow: LeaveWorkflowState; idempotentReplay: boolean } {
    const state = workflowCheckpointStore.get(params.id);
    if (!state) {
      throw new NotFoundError("Leave workflow checkpoint not found.");
    }

    if (
      params.idempotencyKey &&
      state.commitIdempotencyKeys.includes(params.idempotencyKey)
    ) {
      return { workflow: state, idempotentReplay: true };
    }

    if (state.status === "COMPLETED" || state.status === "REJECTED") {
      if (params.idempotencyKey) {
        return { workflow: state, idempotentReplay: true };
      }
      throw new ConflictError(`Workflow is already in terminal state '${state.status}'.`);
    }

    const leaveReq = db.leaveRequests.find((r) => r.id === state.leaveRequestId);
    if (!leaveReq) {
      throw new NotFoundError("Linked leave request not found.");
    }

    if (params.decision === "Rejected") {
      leaveReq.status = "Rejected";
      leaveReq.reviewedBy = params.approverName;
      state.status = "REJECTED";
      state.rejectionReason = params.comment || `Rejected by ${params.approverName}`;
      if (params.idempotencyKey) {
        state.commitIdempotencyKeys.push(params.idempotencyKey);
      }
      appendTrace(state, "REJECTED", "rejection_recorder", state.rejectionReason);
      workflowCheckpointStore.save(state);
      recordAuditEvent({
        actorName: params.approverName,
        actorRole: params.approverRole,
        action: "WORKFLOW_LEAVE_REJECTED",
        targetEntity: `Workflow:${state.id}`,
        metadataBadge: "Leave Workflow",
      });
      return { workflow: state, idempotentReplay: false };
    }

    // Handle HR escalation if extended leave & manager approves first
    if (
      state.requiresHrEscalation &&
      state.currentNode === "AWAIT_HUMAN_APPROVAL" &&
      params.approverRole === "manager"
    ) {
      leaveReq.status = "Pending HR Escalation";
      leaveReq.managerApprovedBy = params.approverName;
      state.status = "ESCALATED";
      if (params.idempotencyKey) {
        state.commitIdempotencyKeys.push(params.idempotencyKey);
      }
      appendTrace(
        state,
        "ESCALATED",
        "hr_escalation_gate",
        `Manager ${params.approverName} approved; awaiting HR Officer`
      );
      workflowCheckpointStore.save(state);
      return { workflow: state, idempotentReplay: false };
    }

    if (
      state.currentNode === "ESCALATED" &&
      params.approverRole !== "hr_officer" &&
      params.approverRole !== "administrator"
    ) {
      throw new ForbiddenError(
        "Escalated leave workflow requires HR Officer or Administrator approval."
      );
    }

    // Commit atomic balance deduction
    leaveEngineService.commitLeaveBalanceDeduction(leaveReq, params.idempotencyKey);
    leaveReq.status = "Approved";
    leaveReq.reviewedBy = params.approverName;

    state.committed = true;
    state.status = "COMPLETED";
    state.approvedBy = params.approverName;
    if (params.idempotencyKey) {
      state.commitIdempotencyKeys.push(params.idempotencyKey);
    }
    appendTrace(
      state,
      "COMMIT_LEAVE",
      "leave_balance_committer",
      `Committed ${state.effectiveDays} day(s) by ${params.approverName}`
    );
    workflowCheckpointStore.save(state);

    recordAuditEvent({
      actorName: params.approverName,
      actorRole: params.approverRole,
      action: "WORKFLOW_LEAVE_COMMITTED",
      targetEntity: `Workflow:${state.id} Leave:${leaveReq.id}`,
      metadataBadge: "Leave Workflow",
    });

    return { workflow: state, idempotentReplay: false };
  },
};
