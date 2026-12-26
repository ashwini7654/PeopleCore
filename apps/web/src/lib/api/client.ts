import { getAccessToken, tryApiRequest } from "@/lib/api/http";
import {
  DEFAULT_NOTIFICATIONS,
  MOCK_ATTENDANCE,
  MOCK_AUDIT_LOGS,
  MOCK_DEPARTMENTS,
  MOCK_DOCUMENTS,
  MOCK_EMPLOYEES,
  MOCK_GOALS,
  MOCK_LEAVE_BALANCES,
  MOCK_LEAVE_REQUESTS,
  MOCK_NOTIFICATIONS,
  MOCK_ONBOARDING_CASES,
  MOCK_PAYROLL_RUNS,
  MOCK_PAYSLIPS,
  MOCK_REVIEWS,
  MOCK_SALARY_COMPONENTS,
  MOCK_SHIFT,
  MOCK_SHIFT_ROSTER,
} from "@/lib/mock-data";
import {
  AppNotification,
  AttendanceCorrectionInput,
  AttendanceRecord,
  AuditLogEntry,
  CreateLeaveRequestInput,
  Department,
  DocumentCategory,
  DocumentItem,
  Employee,
  LeaveBalance,
  LeaveRequest,
  NotificationPreferences,
  OnboardingCase,
  PayrollRun,
  Payslip,
  PerformanceGoal,
  PerformanceReview,
  SalaryComponent,
  ShiftRosterEntry,
  ShiftSchedule,
  UserRole,
} from "@/types/hrms";

// Mutable in-memory store for clean mock API behavior; swap with fetch() to Express backend later.
let attendanceStore: AttendanceRecord[] = [...MOCK_ATTENDANCE];
let leaveBalanceStore: LeaveBalance[] = [...MOCK_LEAVE_BALANCES];
let leaveRequestStore: LeaveRequest[] = [...MOCK_LEAVE_REQUESTS];
let payrollRunStore: PayrollRun[] = [...MOCK_PAYROLL_RUNS];
let goalStore: PerformanceGoal[] = [...MOCK_GOALS];
let onboardingStore: OnboardingCase[] = MOCK_ONBOARDING_CASES.map((c) => ({
  ...c,
  items: c.items.map((item) => ({ ...item })),
}));
let notificationStore: NotificationPreferences = { ...DEFAULT_NOTIFICATIONS };
let clockedInToday = false;
let todayClockInTime: string | null = null;

const delay = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

export const hrmsApi = {
  async getEmployees(query?: string, department?: string): Promise<Employee[]> {
    if (getAccessToken()) {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (department && department !== "All") params.set("department", department);
      const live = await tryApiRequest<Employee[]>(`/api/v1/employees?${params.toString()}`);
      if (live.ok) return live.data;
    }
    await delay();
    return MOCK_EMPLOYEES.filter((emp) => {
      const matchesDept = !department || department === "All" || emp.department === department;
      const q = query?.trim().toLowerCase();
      const matchesQuery =
        !q ||
        emp.name.toLowerCase().includes(q) ||
        emp.title.toLowerCase().includes(q) ||
        emp.email.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  },

  async getDepartments(): Promise<Department[]> {
    await delay();
    return [...MOCK_DEPARTMENTS];
  },

  async getShiftSchedule(): Promise<ShiftSchedule> {
    await delay();
    return { ...MOCK_SHIFT };
  },

  async getShiftRoster(): Promise<ShiftRosterEntry[]> {
    await delay();
    return [...MOCK_SHIFT_ROSTER];
  },

  async getClockState(): Promise<{ clockedIn: boolean; clockInTime: string | null }> {
    await delay(30);
    return { clockedIn: clockedInToday, clockInTime: todayClockInTime };
  },

  async toggleClock(): Promise<{ clockedIn: boolean; clockInTime: string | null }> {
    await delay();
    const now = new Date();
    const hhmm = now.toTimeString().slice(0, 5);
    if (!clockedInToday) {
      clockedInToday = true;
      todayClockInTime = hhmm;
      const todayStr = now.toISOString().slice(0, 10);
      const existing = attendanceStore.find((r) => r.date === todayStr);
      if (!existing) {
        attendanceStore = [
          {
            id: `att-${Date.now()}`,
            employeeId: "emp-101",
            date: todayStr,
            shiftName: "Standard Hybrid",
            clockIn: hhmm,
            clockOut: null,
            totalHours: "In Progress",
            status: "Present",
          },
          ...attendanceStore,
        ];
      }
    } else {
      clockedInToday = false;
      const todayStr = now.toISOString().slice(0, 10);
      attendanceStore = attendanceStore.map((r) =>
        r.date === todayStr ? { ...r, clockOut: hhmm, totalHours: "8h 15m" } : r
      );
    }
    return { clockedIn: clockedInToday, clockInTime: todayClockInTime };
  },

  async getAttendanceLogs(): Promise<AttendanceRecord[]> {
    await delay();
    return [...attendanceStore];
  },

  async submitAttendanceCorrection(input: AttendanceCorrectionInput): Promise<AttendanceRecord> {
    await delay();
    const record: AttendanceRecord = {
      id: `att-corr-${Date.now()}`,
      employeeId: "emp-101",
      date: input.date,
      shiftName: "Standard Hybrid",
      clockIn: input.requestedClockIn,
      clockOut: input.requestedClockOut,
      totalHours: "Pending Review",
      status: "Correction Pending",
      notes: input.reason,
    };
    attendanceStore = [record, ...attendanceStore.filter((r) => r.date !== input.date)];
    return record;
  },

  async getLeaveBalances(): Promise<LeaveBalance[]> {
    await delay();
    return [...leaveBalanceStore];
  },

  async getLeaveRequests(): Promise<LeaveRequest[]> {
    await delay();
    return [...leaveRequestStore];
  },

  async createLeaveRequest(
    input: CreateLeaveRequestInput,
    employeeName: string,
    department: string,
    employeeId: string
  ): Promise<LeaveRequest> {
    await delay();
    const start = new Date(input.startDate);
    const end = new Date(input.endDate);
    const diffDays = Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    );

    const hasOverlap = leaveRequestStore.some(
      (req) =>
        req.employeeId === employeeId &&
        req.status !== "Rejected" &&
        !(input.endDate < req.startDate || input.startDate > req.endDate)
    );
    if (hasOverlap) {
      throw new Error("Selected dates overlap with an existing pending or approved leave request.");
    }

    const created: LeaveRequest = {
      id: `lv-${Date.now()}`,
      employeeId,
      employeeName,
      department,
      type: input.type,
      startDate: input.startDate,
      endDate: input.endDate,
      days: diffDays,
      reason: input.reason,
      status: "Pending",
      submittedAt: new Date().toISOString().slice(0, 10),
    };
    leaveRequestStore = [created, ...leaveRequestStore];
    leaveBalanceStore = leaveBalanceStore.map((b) =>
      b.type === input.type
        ? {
            ...b,
            pendingDays: b.pendingDays + diffDays,
            remainingDays: Math.max(0, b.remainingDays - diffDays),
          }
        : b
    );
    return created;
  },

  async reviewLeaveRequest(
    id: string,
    decision: "Approved" | "Rejected",
    reviewerName: string
  ): Promise<LeaveRequest> {
    await delay();
    let updated: LeaveRequest | undefined;
    leaveRequestStore = leaveRequestStore.map((req) => {
      if (req.id === id) {
        updated = { ...req, status: decision, reviewedBy: reviewerName };
        return updated;
      }
      return req;
    });
    if (!updated) throw new Error("Leave request not found.");
    return updated;
  },

  async getPayrollRuns(): Promise<PayrollRun[]> {
    if (getAccessToken()) {
      const live = await tryApiRequest<PayrollRun[]>("/api/v1/payroll/runs");
      if (live.ok) return live.data;
    }
    await delay();
    return [...payrollRunStore];
  },

  async executePayrollRun(periodLabel: string, payDate: string): Promise<PayrollRun> {
    if (getAccessToken()) {
      const live = await tryApiRequest<PayrollRun>("/api/v1/payroll/runs", {
        method: "POST",
        headers: { "Idempotency-Key": `ui-${periodLabel}` },
        body: JSON.stringify({ periodLabel, payDate }),
      });
      if (live.ok) return live.data;
      if (!live.unreachable && live.message) throw new Error(live.message);
    }
    await delay();
    const existing = payrollRunStore.find((r) => r.periodLabel === periodLabel);
    if (existing) return existing;
    const created: PayrollRun = {
      id: `pr-${Date.now()}`,
      periodLabel,
      payDate,
      employeeCount: MOCK_EMPLOYEES.length,
      grossTotal: 74200,
      deductionsTotal: 18550,
      netTotal: 55650,
      status: "Pending Approval",
    };
    payrollRunStore = [created, ...payrollRunStore];
    return created;
  },

  async approvePayrollRun(id: string): Promise<PayrollRun> {
    if (getAccessToken()) {
      const live = await tryApiRequest<PayrollRun>(`/api/v1/payroll/runs/${id}/approve`, {
        method: "POST",
      });
      if (live.ok) return live.data;
    }
    await delay();
    let updated: PayrollRun | undefined;
    payrollRunStore = payrollRunStore.map((run) => {
      if (run.id === id) {
        updated = { ...run, status: "Processed" };
        return updated;
      }
      return run;
    });
    if (!updated) throw new Error("Payroll run not found.");
    return updated;
  },

  async getSalaryComponents(): Promise<SalaryComponent[]> {
    await delay();
    return [...MOCK_SALARY_COMPONENTS];
  },

  async getPayslips(): Promise<Payslip[]> {
    await delay();
    return [...MOCK_PAYSLIPS];
  },

  async getGoals(): Promise<PerformanceGoal[]> {
    await delay();
    return [...goalStore];
  },

  async updateGoalProgress(id: string, progress: number): Promise<PerformanceGoal> {
    await delay();
    let updated: PerformanceGoal | undefined;
    goalStore = goalStore.map((g) => {
      if (g.id === id) {
        updated = {
          ...g,
          progress,
          status: progress >= 100 ? "Completed" : "On Track",
        };
        return updated;
      }
      return g;
    });
    if (!updated) throw new Error("Goal not found.");
    return updated;
  },

  async getReviews(): Promise<PerformanceReview[]> {
    await delay();
    return [...MOCK_REVIEWS];
  },

  async getOnboardingCases(): Promise<OnboardingCase[]> {
    await delay();
    return onboardingStore.map((c) => ({ ...c, items: [...c.items] }));
  },

  async toggleOnboardingItem(caseId: string, itemId: string): Promise<OnboardingCase> {
    await delay();
    let updated: OnboardingCase | undefined;
    onboardingStore = onboardingStore.map((c) => {
      if (c.id !== caseId) return c;
      updated = {
        ...c,
        items: c.items.map((item) =>
          item.id === itemId ? { ...item, completed: !item.completed } : item
        ),
      };
      return updated;
    });
    if (!updated) throw new Error("Onboarding case not found.");
    return updated;
  },

  async getDocuments(
    role: UserRole,
    query?: string,
    category?: DocumentCategory | "All"
  ): Promise<DocumentItem[]> {
    await delay();
    return MOCK_DOCUMENTS.filter((doc) => {
      const allowed = !doc.restrictedToRoles || doc.restrictedToRoles.includes(role);
      const matchesCat = !category || category === "All" || doc.category === category;
      const q = query?.trim().toLowerCase();
      const matchesQuery =
        !q ||
        doc.title.toLowerCase().includes(q) ||
        doc.owner.toLowerCase().includes(q);
      return allowed && matchesCat && matchesQuery;
    });
  },

  async getAuditLogs(category?: string, query?: string): Promise<AuditLogEntry[]> {
    await delay();
    return MOCK_AUDIT_LOGS.filter((log) => {
      const matchesCat = !category || category === "All" || log.metadataBadge === category;
      const q = query?.trim().toLowerCase();
      const matchesQuery =
        !q ||
        log.actorName.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetEntity.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  },

  async getNotifications(): Promise<AppNotification[]> {
    await delay(20);
    return [...MOCK_NOTIFICATIONS];
  },

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    await delay();
    return { ...notificationStore };
  },

  async updateNotificationPreferences(
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    await delay();
    notificationStore = { ...prefs };
    return { ...notificationStore };
  },
};
