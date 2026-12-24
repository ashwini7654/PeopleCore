import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../lib/errors";
import { recordAuditEvent } from "../lib/security/access-control";
import { db } from "../repositories/memory-store";
import { LeaveBalance, LeaveRequest, LeaveType, Role } from "../types/domain";
import { getHolidayForDate } from "./attendance-engine.service";

export const LEAVE_ESCALATION_THRESHOLD_DAYS = Number(
  process.env.LEAVE_ESCALATION_THRESHOLD_DAYS || 5
);

export function getOrInitLeaveBalances(employeeId: string): LeaveBalance[] {
  if (!db.leaveBalances[employeeId]) {
    db.leaveBalances[employeeId] = [
      { type: "Annual", totalDays: 20, usedDays: 0, pendingDays: 0, remainingDays: 20 },
      { type: "Sick", totalDays: 10, usedDays: 0, pendingDays: 0, remainingDays: 10 },
      { type: "Personal", totalDays: 5, usedDays: 0, pendingDays: 0, remainingDays: 5 },
      { type: "Parental", totalDays: 60, usedDays: 0, pendingDays: 0, remainingDays: 60 },
    ];
  }
  return db.leaveBalances[employeeId];
}

export function computeEffectiveLeaveDays(
  startDate: string,
  endDate: string
): { effectiveDays: number; excludedHolidayDates: string[] } {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new BadRequestError("Invalid leave date range.");
  }

  let effectiveDays = 0;
  const excludedHolidayDates: string[] = [];
  const cursor = new Date(start.getTime());

  while (cursor <= end) {
    const dayOfWeek = cursor.getUTCDay();
    const dateStr = cursor.toISOString().slice(0, 10);
    const holiday = getHolidayForDate(dateStr);

    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      if (holiday) {
        excludedHolidayDates.push(dateStr);
      } else {
        effectiveDays += 1;
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { effectiveDays, excludedHolidayDates };
}

export function hasOverlappingLeave(
  employeeId: string,
  startDate: string,
  endDate: string
): boolean {
  return db.leaveRequests.some(
    (req) =>
      req.employeeId === employeeId &&
      req.status !== "Rejected" &&
      !(endDate < req.startDate || startDate > req.endDate)
  );
}

export const leaveEngineService = {
  getLeaveOverview(employeeId: string, role: Role) {
    const balances = getOrInitLeaveBalances(employeeId);
    const isApprover =
      role === "manager" || role === "hr_officer" || role === "administrator";
    const requests = isApprover
      ? db.leaveRequests
      : db.leaveRequests.filter((r) => r.employeeId === employeeId);
    return { balances, requests };
  },

  createLeaveRequest(
    employeeId: string,
    employeeName: string,
    department: string,
    input: { type: LeaveType; startDate: string; endDate: string; reason: string }
  ): LeaveRequest {
    if (hasOverlappingLeave(employeeId, input.startDate, input.endDate)) {
      throw new ConflictError(
        "Selected dates overlap with an existing pending or approved leave request."
      );
    }

    const { effectiveDays, excludedHolidayDates } = computeEffectiveLeaveDays(
      input.startDate,
      input.endDate
    );

    if (effectiveDays <= 0) {
      throw new BadRequestError(
        "Selected date range contains only weekends or public holidays."
      );
    }

    const balances = getOrInitLeaveBalances(employeeId);
    const bal = balances.find((b) => b.type === input.type);
    if (!bal || bal.remainingDays < effectiveDays) {
      throw new BadRequestError(`Insufficient ${input.type} leave balance.`);
    }

    const requiresHrEscalation = effectiveDays > LEAVE_ESCALATION_THRESHOLD_DAYS;

    const created: LeaveRequest = {
      id: `lv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId,
      employeeName,
      department,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      days: effectiveDays,
      excludedHolidayDates,
      reason: input.reason,
      status: "Pending",
      requiresHrEscalation,
      balanceDeducted: false,
      approvalIdempotencyKeys: [],
      submittedAt: new Date().toISOString().slice(0, 10),
    };

    db.leaveRequests.unshift(created);
    return created;
  },

  /**
   * Atomically deducts leave balance with snapshot + rollback on error,
   * and enforces idempotencyKey protection against double deductions.
   */
  commitLeaveBalanceDeduction(req: LeaveRequest, idempotencyKey?: string): boolean {
    if (req.balanceDeducted) {
      return false;
    }
    if (idempotencyKey && req.approvalIdempotencyKeys?.includes(idempotencyKey)) {
      return false;
    }

    const balances = getOrInitLeaveBalances(req.employeeId);
    const snapshot = balances.map((b) => ({ ...b }));

    try {
      const target = balances.find((b) => b.type === req.type);
      if (!target) {
        throw new BadRequestError(`Leave balance type '${req.type}' not found.`);
      }
      if (target.remainingDays < req.days) {
        throw new BadRequestError(`Insufficient ${req.type} leave balance to commit.`);
      }

      target.usedDays += req.days;
      target.remainingDays -= req.days;
      req.balanceDeducted = true;
      if (idempotencyKey) {
        req.approvalIdempotencyKeys = [
          ...(req.approvalIdempotencyKeys ?? []),
          idempotencyKey,
        ];
      }
      return true;
    } catch (err) {
      // Rollback balance snapshot on any failure
      db.leaveBalances[req.employeeId] = snapshot;
      throw err;
    }
  },

  reviewLeaveRequest(
    id: string,
    decision: "Approved" | "Rejected",
    reviewerName: string,
    reviewerRole: Role,
    idempotencyKey?: string
  ): { request: LeaveRequest; idempotentReplay: boolean } {
    const req = db.leaveRequests.find((r) => r.id === id);
    if (!req) {
      throw new NotFoundError("Leave request not found.");
    }

    if (idempotencyKey && req.approvalIdempotencyKeys?.includes(idempotencyKey)) {
      return { request: req, idempotentReplay: true };
    }

    if (req.status === "Approved" || req.status === "Rejected") {
      if (idempotencyKey) {
        return { request: req, idempotentReplay: true };
      }
      throw new ConflictError(`Leave request is already ${req.status}.`);
    }

    if (decision === "Rejected") {
      req.status = "Rejected";
      req.reviewedBy = reviewerName;
      if (idempotencyKey) {
        req.approvalIdempotencyKeys = [
          ...(req.approvalIdempotencyKeys ?? []),
          idempotencyKey,
        ];
      }
      recordAuditEvent({
        actorName: reviewerName,
        actorRole: reviewerRole,
        action: "REJECTED_LEAVE_REQUEST",
        targetEntity: `LeaveRequest:${req.id}`,
        metadataBadge: "Leave",
      });
      return { request: req, idempotentReplay: false };
    }

    // Multi-step escalation: > threshold days requires manager first, then HR/Admin
    if (req.requiresHrEscalation && req.status === "Pending") {
      req.managerApprovedBy = reviewerName;
      if (reviewerRole === "manager") {
        req.status = "Pending HR Escalation";
        if (idempotencyKey) {
          req.approvalIdempotencyKeys = [
            ...(req.approvalIdempotencyKeys ?? []),
            idempotencyKey,
          ];
        }
        recordAuditEvent({
          actorName: reviewerName,
          actorRole: reviewerRole,
          action: "ESCALATED_LEAVE_REQUEST_TO_HR",
          targetEntity: `LeaveRequest:${req.id}`,
          metadataBadge: "Leave",
        });
        return { request: req, idempotentReplay: false };
      }
    }

    if (
      req.status === "Pending HR Escalation" &&
      reviewerRole !== "hr_officer" &&
      reviewerRole !== "administrator"
    ) {
      throw new ForbiddenError(
        "Extended leave requests require HR Officer or Administrator final approval."
      );
    }

    this.commitLeaveBalanceDeduction(req, idempotencyKey);
    req.status = "Approved";
    req.reviewedBy = reviewerName;
    if (req.requiresHrEscalation) {
      req.hrApprovedBy = reviewerName;
    }

    recordAuditEvent({
      actorName: reviewerName,
      actorRole: reviewerRole,
      action: "APPROVED_LEAVE_REQUEST",
      targetEntity: `LeaveRequest:${req.id}`,
      metadataBadge: "Leave",
    });

    return { request: req, idempotentReplay: false };
  },
};
