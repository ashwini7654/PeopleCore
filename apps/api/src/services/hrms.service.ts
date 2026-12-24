import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../lib/errors";
import {
  recordAuditEvent,
  serializeEmployeeForViewer,
  serializePayslipForViewer,
} from "../lib/security/access-control";
import { db } from "../repositories/memory-store";
import {
  ALL_ROLES,
  LeaveType,
  PaginationMeta,
  Role,
} from "../types/domain";

function paginate<T>(items: T[], page: number, limit: number): { items: T[]; pagination: PaginationMeta } {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * limit;
  return {
    items: items.slice(start, start + limit),
    pagination: { page: safePage, limit, total, totalPages },
  };
}

export const hrmsService = {
  listEmployees(
    viewerEmployeeId: string,
    viewerRole: Role,
    query?: string,
    department?: string,
    page = 1,
    limit = 20
  ) {
    const filtered = db.employees
      .filter((emp) => {
        const matchesDept = !department || department === "All" || emp.department === department;
        const q = query?.trim().toLowerCase();
        const matchesQuery =
          !q ||
          emp.name.toLowerCase().includes(q) ||
          emp.title.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.employeeCode.toLowerCase().includes(q);
        return matchesDept && matchesQuery;
      })
      .map((emp) => serializeEmployeeForViewer(emp, viewerEmployeeId, viewerRole));
    return paginate(filtered, page, limit);
  },

  getEmployeeById(
    targetId: string,
    viewerEmployeeId: string,
    viewerRole: Role,
    viewerName: string
  ) {
    const emp = db.employees.find((e) => e.id === targetId);
    if (!emp) throw new NotFoundError("Employee not found.");
    const serialized = serializeEmployeeForViewer(emp, viewerEmployeeId, viewerRole);
    if (!serialized.salaryMasked) {
      recordAuditEvent({
        actorName: viewerName,
        actorRole: viewerRole,
        action: "SALARY_VIEWED",
        targetEntity: `Employee:${emp.id}`,
        metadataBadge: "Compensation",
      });
    }
    return serialized;
  },

  changeEmployeeRole(
    targetId: string,
    newRole: Role,
    actorName: string,
    actorRole: Role
  ) {
    const emp = db.employees.find((e) => e.id === targetId);
    if (!emp) throw new NotFoundError("Employee not found.");
    const previousRole = emp.role;
    emp.role = newRole;
    const user = db.users.find((u) => u.employeeId === targetId);
    if (user) user.role = newRole;

    recordAuditEvent({
      actorName,
      actorRole,
      action: "ROLE_CHANGED",
      targetEntity: `Employee:${emp.id} (${previousRole}->${newRole})`,
      metadataBadge: "Security",
    });
    return emp;
  },

  listDepartments() {
    return db.departments;
  },

  listRoles() {
    return ALL_ROLES;
  },

  listShifts() {
    return db.shiftRoster;
  },

  listAttendance(employeeId: string) {
    return db.attendanceLogs.filter((a) => a.employeeId === employeeId);
  },

  clockInOrOut(employeeId: string) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const existing = db.attendanceLogs.find(
      (a) => a.employeeId === employeeId && a.date === todayStr
    );

    if (!existing) {
      const created = {
        id: `att-${Date.now()}`,
        employeeId,
        date: todayStr,
        shiftName: "Standard Hybrid",
        clockIn: nowTime,
        clockOut: null,
        totalHours: "In Progress",
        status: "Present" as const,
      };
      db.attendanceLogs.unshift(created);
      return { action: "clock_in", record: created };
    }

    if (!existing.clockOut) {
      existing.clockOut = nowTime;
      existing.totalHours = "8h 15m";
      return { action: "clock_out", record: existing };
    }

    throw new BadRequestError("You have already clocked in and out for today.");
  },

  submitAttendanceCorrection(
    employeeId: string,
    input: { date: string; requestedClockIn: string; requestedClockOut: string; reason: string }
  ) {
    const record = {
      id: `att-corr-${Date.now()}`,
      employeeId,
      date: input.date,
      shiftName: "Standard Hybrid",
      clockIn: input.requestedClockIn,
      clockOut: input.requestedClockOut,
      totalHours: "Pending Review",
      status: "Correction Pending" as const,
      notes: input.reason,
    };
    db.attendanceLogs = [
      record,
      ...db.attendanceLogs.filter((r) => !(r.employeeId === employeeId && r.date === input.date)),
    ];
    return record;
  },

  getLeaveOverview(employeeId: string, role: Role) {
    const balances = db.leaveBalances[employeeId] ?? [
      { type: "Annual" as LeaveType, totalDays: 20, usedDays: 0, pendingDays: 0, remainingDays: 20 },
      { type: "Sick" as LeaveType, totalDays: 10, usedDays: 0, pendingDays: 0, remainingDays: 10 },
      { type: "Personal" as LeaveType, totalDays: 5, usedDays: 0, pendingDays: 0, remainingDays: 5 },
      { type: "Parental" as LeaveType, totalDays: 60, usedDays: 0, pendingDays: 0, remainingDays: 60 },
    ];
    const isApprover = role === "manager" || role === "hr_officer" || role === "administrator";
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
  ) {
    const hasOverlap = db.leaveRequests.some(
      (req) =>
        req.employeeId === employeeId &&
        req.status !== "Rejected" &&
        !(input.endDate < req.startDate || input.startDate > req.endDate)
    );
    if (hasOverlap) {
      throw new ConflictError(
        "Selected dates overlap with an existing pending or approved leave request."
      );
    }

    const start = new Date(input.startDate);
    const end = new Date(input.endDate);
    const days = Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    const balances = db.leaveBalances[employeeId];
    if (balances) {
      const bal = balances.find((b) => b.type === input.type);
      if (bal && bal.remainingDays < days) {
        throw new BadRequestError(`Insufficient ${input.type} leave balance.`);
      }
      if (bal) {
        bal.pendingDays += days;
        bal.remainingDays -= days;
      }
    }

    const created = {
      id: `lv-${Date.now()}`,
      employeeId,
      employeeName,
      department,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      days,
      reason: input.reason,
      status: "Pending" as const,
      submittedAt: new Date().toISOString().slice(0, 10),
    };
    db.leaveRequests.unshift(created);
    return created;
  },

  reviewLeaveRequest(
    id: string,
    decision: "Approved" | "Rejected",
    reviewerName: string,
    reviewerRole: Role
  ) {
    const req = db.leaveRequests.find((r) => r.id === id);
    if (!req) throw new NotFoundError("Leave request not found.");

    req.status = decision;
    req.reviewedBy = reviewerName;

    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorName: reviewerName,
      actorRole: reviewerRole,
      action: decision === "Approved" ? "APPROVED_LEAVE_REQUEST" : "REJECTED_LEAVE_REQUEST",
      targetEntity: `LeaveRequest:${req.id}`,
      timestamp: new Date().toISOString(),
      metadataBadge: "Leave",
    });

    return req;
  },

  listPayrollRuns() {
    return db.payrollRuns;
  },

  approvePayrollRun(id: string, actorName: string, actorRole: Role) {
    const run = db.payrollRuns.find((r) => r.id === id);
    if (!run) throw new NotFoundError("Payroll run not found.");
    if (run.status === "Locked") {
      throw new ConflictError("Locked payroll runs cannot be modified.");
    }
    run.status = "Processed";
    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorName,
      actorRole,
      action: "APPROVED_PAYROLL_RUN",
      targetEntity: `PayrollRun:${run.id}`,
      timestamp: new Date().toISOString(),
      metadataBadge: "Payroll",
    });
    return run;
  },

  listSalaryComponents() {
    return db.salaryComponents;
  },

  createSalaryComponent(
    input: {
      name: string;
      code: string;
      category: "Earning" | "Deduction" | "Employer Contribution";
      calculationType: "Fixed" | "Percentage of Base";
      defaultValue: string;
      taxable: boolean;
    },
    actorName: string,
    actorRole: Role
  ) {
    const created = {
      id: `sc-${Date.now()}`,
      ...input,
      status: "Active" as const,
    };
    db.salaryComponents.push(created);
    db.auditLogs.unshift({
      id: `aud-${Date.now()}`,
      actorName,
      actorRole,
      action: "CREATED_SALARY_COMPONENT",
      targetEntity: `SalaryComponent:${created.code}`,
      timestamp: new Date().toISOString(),
      metadataBadge: "Compensation",
    });
    return created;
  },

  listPayslips(employeeId: string, role: Role, actorName: string) {
    const list =
      role === "hr_officer" || role === "payroll_specialist" || role === "administrator"
        ? db.payslips
        : db.payslips.filter((p) => p.employeeId === employeeId);
    if (list.length > 0) {
      recordAuditEvent({
        actorName,
        actorRole: role,
        action: "SALARY_VIEWED",
        targetEntity: `Payslips:${employeeId}`,
        metadataBadge: "Payroll",
      });
    }
    return list.map((p) => serializePayslipForViewer(p, employeeId, role));
  },

  getPerformance(employeeId: string) {
    return {
      goals: db.goals.filter((g) => g.employeeId === employeeId),
      reviews: db.reviews.filter((r) => r.employeeId === employeeId),
    };
  },

  updateGoalProgress(id: string, progress: number) {
    const goal = db.goals.find((g) => g.id === id);
    if (!goal) throw new NotFoundError("Goal not found.");
    goal.progress = progress;
    goal.status = progress >= 100 ? "Completed" : "On Track";
    return goal;
  },

  submitSelfReview(employeeId: string, selfReflection: string) {
    const review = db.reviews.find((r) => r.employeeId === employeeId);
    if (!review) throw new NotFoundError("Active performance review not found.");
    review.selfReflection = selfReflection;
    review.status = "Completed";
    return review;
  },

  listOnboardingCases() {
    return db.onboardingCases;
  },

  toggleOnboardingItem(caseId: string, itemId: string) {
    const c = db.onboardingCases.find((item) => item.id === caseId);
    if (!c) throw new NotFoundError("Onboarding case not found.");
    const task = c.items.find((i) => i.id === itemId);
    if (!task) throw new NotFoundError("Checklist item not found.");
    task.completed = !task.completed;
    return c;
  },

  listDocuments(role: Role, category?: string, query?: string) {
    return db.documents.filter((doc) => {
      if (doc.isDeleted || doc.isRevoked) return false;
      const allowed = !doc.restrictedToRoles || doc.restrictedToRoles.includes(role);
      const matchesCat = !category || category === "All" || doc.category === category;
      const q = query?.trim().toLowerCase();
      const matchesQuery =
        !q || doc.title.toLowerCase().includes(q) || doc.owner.toLowerCase().includes(q);
      return allowed && matchesCat && matchesQuery;
    });
  },

  getDocumentById(docId: string, role: Role, actorName: string) {
    const doc = db.documents.find((d) => d.id === docId);
    if (!doc || doc.isDeleted || doc.isRevoked) {
      throw new NotFoundError("Document not found.");
    }
    if (doc.restrictedToRoles && !doc.restrictedToRoles.includes(role)) {
      recordAuditEvent({
        actorName,
        actorRole: role,
        action: "AUTHORIZATION_DENIED",
        targetEntity: `Document:${doc.id}`,
        metadataBadge: "Security",
      });
      throw new ForbiddenError("You are not authorized to access this document.");
    }
    recordAuditEvent({
      actorName,
      actorRole: role,
      action: "DOCUMENT_ACCESSED",
      targetEntity: `Document:${doc.id}`,
      metadataBadge: "Documents",
    });
    return doc;
  },

  listAuditLogs(category?: string, query?: string, page = 1, limit = 25) {
    const filtered = db.auditLogs.filter((log) => {
      const matchesCat = !category || category === "All" || log.metadataBadge === category;
      const q = query?.trim().toLowerCase();
      const matchesQuery =
        !q ||
        log.actorName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetEntity.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
    return paginate(filtered, page, limit);
  },
};
