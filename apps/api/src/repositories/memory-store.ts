import bcrypt from "bcryptjs";
import {
  AIHistoryEntry,
  AIRequestMetadata,
  AttendanceRecord,
  AuditLogEntry,
  AuthUserRecord,
  Department,
  DocumentItem,
  Employee,
  LeaveBalance,
  LeaveRequest,
  OnboardingCase,
  PayrollRun,
  Payslip,
  PerformanceGoal,
  PerformanceReview,
  SalaryComponent,
  ShiftRosterEntry,
} from "../types/domain";

const DEFAULT_DEMO_HASH = bcrypt.hashSync("Password123!", 6);

export class InMemoryRepository {
  public users: AuthUserRecord[] = [];
  public refreshTokens = new Set<string>();
  public departments: Department[] = [];
  public employees: Employee[] = [];
  public shiftRoster: ShiftRosterEntry[] = [];
  public attendanceLogs: AttendanceRecord[] = [];
  public leaveBalances: Record<string, LeaveBalance[]> = {};
  public leaveRequests: LeaveRequest[] = [];
  public payrollRuns: PayrollRun[] = [];
  public salaryComponents: SalaryComponent[] = [];
  public payslips: Payslip[] = [];
  public goals: PerformanceGoal[] = [];
  public reviews: PerformanceReview[] = [];
  public onboardingCases: OnboardingCase[] = [];
  public documents: DocumentItem[] = [];
  public auditLogs: AuditLogEntry[] = [];
  public aiHistory: AIHistoryEntry[] = [];
  public aiMetadata: AIRequestMetadata[] = [];
  public aiApprovals: import("../types/domain").AIApprovalRequest[] = [];
  public holidays: import("../types/domain").HolidayEntry[] = [];
  public attendanceIdempotencyIndex = new Map<string, AttendanceRecord>();

  constructor() {
    this.seed();
  }

  public seed() {
    this.refreshTokens.clear();
    this.aiHistory = [];
    this.aiMetadata = [];
    this.aiApprovals = [];
    this.attendanceIdempotencyIndex.clear();
    this.holidays = [
      { date: "2026-12-25", name: "Christmas Day" },
      { date: "2027-01-01", name: "New Year's Day" },
      { date: "2027-01-18", name: "Martin Luther King Jr. Day" },
    ];

    this.departments = [
      {
        id: "dept-eng",
        name: "Engineering",
        headName: "Elena Vance",
        headTitle: "VP of Engineering",
        memberCount: 24,
        location: "San Francisco / Remote",
      },
      {
        id: "dept-people",
        name: "People Operations",
        headName: "Marcus Sterling",
        headTitle: "Director of People",
        memberCount: 8,
        location: "New York",
      },
      {
        id: "dept-fin",
        name: "Finance & Payroll",
        headName: "Priya Nair",
        headTitle: "Head of Finance",
        memberCount: 6,
        location: "Chicago",
      },
      {
        id: "dept-design",
        name: "Product Design",
        headName: "Lucas Meyer",
        headTitle: "Design Lead",
        memberCount: 10,
        location: "Austin / Remote",
      },
    ];

    this.employees = [
      {
        id: "emp-101",
        employeeCode: "PC-1042",
        name: "Jordan Taylor",
        email: "jordan.taylor@peoplecore.io",
        role: "employee",
        title: "Senior Product Engineer",
        department: "Engineering",
        managerName: "Elena Vance",
        location: "San Francisco, CA",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2023-04-12",
        phone: "+1 (415) 555-0142",
        baseSalary: 118000,
      },
      {
        id: "emp-102",
        employeeCode: "PC-1011",
        name: "Elena Vance",
        email: "elena.vance@peoplecore.io",
        role: "manager",
        title: "VP of Engineering",
        department: "Engineering",
        managerName: "David Chen",
        location: "San Francisco, CA",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2021-02-01",
        phone: "+1 (415) 555-0111",
        baseSalary: 185000,
      },
      {
        id: "emp-103",
        employeeCode: "PC-1018",
        name: "Marcus Sterling",
        email: "marcus.sterling@peoplecore.io",
        role: "hr_officer",
        title: "Director of People",
        department: "People Operations",
        managerName: "David Chen",
        location: "New York, NY",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2021-09-15",
        phone: "+1 (212) 555-0118",
      },
      {
        id: "emp-104",
        employeeCode: "PC-1025",
        name: "Priya Nair",
        email: "priya.nair@peoplecore.io",
        role: "payroll_specialist",
        title: "Lead Payroll & Compliance Specialist",
        department: "Finance & Payroll",
        managerName: "David Chen",
        location: "Chicago, IL",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2022-03-10",
        phone: "+1 (312) 555-0125",
      },
      {
        id: "emp-105",
        employeeCode: "PC-1001",
        name: "David Chen",
        email: "david.chen@peoplecore.io",
        role: "administrator",
        title: "Chief Operating Officer",
        department: "People Operations",
        managerName: "Board",
        location: "San Francisco, CA",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2020-01-10",
        phone: "+1 (415) 555-0101",
      },
      {
        id: "emp-106",
        employeeCode: "PC-1056",
        name: "Sofia Alvarez",
        email: "sofia.alvarez@peoplecore.io",
        role: "employee",
        title: "Staff UX Researcher",
        department: "Product Design",
        managerName: "Elena Vance",
        location: "Austin, TX",
        employmentType: "Full-Time",
        status: "On Leave",
        joinedAt: "2023-08-21",
        phone: "+1 (512) 555-0156",
      },
      {
        id: "emp-107",
        employeeCode: "PC-1063",
        name: "Noah Kim",
        email: "noah.kim@peoplecore.io",
        role: "employee",
        title: "Platform Reliability Engineer",
        department: "Engineering",
        managerName: "Elena Vance",
        location: "Seattle, WA",
        employmentType: "Full-Time",
        status: "Active",
        joinedAt: "2024-01-08",
        phone: "+1 (206) 555-0163",
      },
      {
        id: "emp-108",
        employeeCode: "PC-1071",
        name: "Hannah Brooks",
        email: "hannah.brooks@peoplecore.io",
        role: "employee",
        title: "People Partner",
        department: "People Operations",
        managerName: "Marcus Sterling",
        location: "New York, NY",
        employmentType: "Full-Time",
        status: "Onboarding",
        joinedAt: "2026-12-01",
        phone: "+1 (212) 555-0171",
      },
    ];

    this.users = this.employees.slice(0, 5).map((emp, idx) => ({
      id: `usr-${idx + 1}`,
      employeeId: emp.id,
      name: emp.name,
      email: emp.email,
      passwordHash: DEFAULT_DEMO_HASH,
      role: emp.role,
      department: emp.department,
      title: emp.title,
    }));

    this.shiftRoster = [
      {
        id: "sr-1",
        shiftName: "Standard Hybrid Day",
        team: "Product & Engineering",
        startTime: "09:00",
        endTime: "17:30",
        days: "Mon – Fri",
        isOvernight: false,
      },
      {
        id: "sr-2",
        shiftName: "EMEA Overlap Shift",
        team: "People Operations",
        startTime: "07:00",
        endTime: "15:30",
        days: "Mon – Fri",
        isOvernight: false,
      },
      {
        id: "sr-3",
        shiftName: "SRE Night Watch",
        team: "Platform Reliability",
        startTime: "22:00",
        endTime: "06:00 (+1d)",
        days: "Mon – Thu",
        isOvernight: true,
      },
    ];

    this.attendanceLogs = [
      {
        id: "att-1",
        employeeId: "emp-101",
        date: "2026-12-23",
        shiftName: "Standard Hybrid",
        clockIn: "08:57",
        clockOut: "17:34",
        totalHours: "8h 37m",
        status: "Present",
      },
      {
        id: "att-2",
        employeeId: "emp-101",
        date: "2026-12-22",
        shiftName: "Standard Hybrid",
        clockIn: "09:14",
        clockOut: "17:42",
        totalHours: "8h 28m",
        status: "Late",
        notes: "Transit delay reported",
      },
    ];

    this.leaveBalances = {
      "emp-101": [
        { type: "Annual", totalDays: 20, usedDays: 7, pendingDays: 2, remainingDays: 11 },
        { type: "Sick", totalDays: 10, usedDays: 2, pendingDays: 0, remainingDays: 8 },
        { type: "Personal", totalDays: 5, usedDays: 1, pendingDays: 0, remainingDays: 4 },
        { type: "Parental", totalDays: 60, usedDays: 0, pendingDays: 0, remainingDays: 60 },
      ],
    };

    this.leaveRequests = [
      {
        id: "lv-201",
        employeeId: "emp-101",
        employeeName: "Jordan Taylor",
        department: "Engineering",
        type: "Annual",
        startDate: "2027-01-14",
        endDate: "2027-01-15",
        days: 2,
        reason: "Family winter trip",
        status: "Pending",
        submittedAt: "2026-12-20",
      },
      {
        id: "lv-203",
        employeeId: "emp-107",
        employeeName: "Noah Kim",
        department: "Engineering",
        type: "Sick",
        startDate: "2026-12-28",
        endDate: "2026-12-29",
        days: 2,
        reason: "Dental procedure & recovery",
        status: "Pending",
        submittedAt: "2026-12-22",
      },
    ];

    this.payrollRuns = [
      {
        id: "pr-2026-12",
        periodLabel: "December 2026",
        payDate: "2026-12-31",
        employeeCount: 48,
        grossTotal: 412800,
        deductionsTotal: 108450,
        netTotal: 304350,
        status: "Pending Approval",
      },
      {
        id: "pr-2026-11",
        periodLabel: "November 2026",
        payDate: "2026-11-30",
        employeeCount: 47,
        grossTotal: 404200,
        deductionsTotal: 106120,
        netTotal: 298080,
        status: "Locked",
      },
    ];

    this.salaryComponents = [
      {
        id: "sc-1",
        name: "Base Salary",
        code: "BASE",
        category: "Earning",
        calculationType: "Fixed",
        defaultValue: "Contractual",
        taxable: true,
        status: "Active",
      },
      {
        id: "sc-2",
        name: "Hybrid Work Stipend",
        code: "STIPEND_HYB",
        category: "Earning",
        calculationType: "Fixed",
        defaultValue: "$250.00 / mo",
        taxable: true,
        status: "Active",
      },
      {
        id: "sc-3",
        name: "401(k) Employee Match",
        code: "RET_401K",
        category: "Deduction",
        calculationType: "Percentage of Base",
        defaultValue: "3.0%",
        taxable: false,
        status: "Active",
      },
    ];

    this.payslips = [
      {
        id: "ps-2026-11",
        employeeId: "emp-101",
        employeeName: "Jordan Taylor",
        employeeCode: "PC-1042",
        department: "Engineering",
        title: "Senior Product Engineer",
        periodLabel: "November 2026",
        payDate: "2026-11-30",
        grossPay: 10833.33,
        totalDeductions: 2925.0,
        netPay: 7908.33,
        currency: "USD",
        lineItems: [
          { label: "Base Salary", amount: 9833.33, category: "earning" },
          { label: "Hybrid Work Stipend", amount: 250.0, category: "earning" },
          { label: "On-Call Allowance", amount: 750.0, category: "earning" },
          { label: "Federal Income Tax", amount: 1840.0, category: "tax" },
          { label: "State Income Tax", amount: 520.0, category: "tax" },
          { label: "Health & Dental Insurance", amount: 265.0, category: "deduction" },
          { label: "401(k) Contribution (3%)", amount: 300.0, category: "deduction" },
        ],
      },
    ];

    this.goals = [
      {
        id: "goal-1",
        employeeId: "emp-101",
        title: "Ship PeopleCore Self-Service Portal v2",
        category: "Delivery",
        progress: 85,
        dueDate: "2026-12-30",
        status: "On Track",
      },
      {
        id: "goal-2",
        employeeId: "emp-101",
        title: "Reduce CI/CD build & test cycle under 4 minutes",
        category: "Delivery",
        progress: 100,
        dueDate: "2026-11-15",
        status: "Completed",
      },
    ];

    this.reviews = [
      {
        id: "rev-1",
        employeeId: "emp-101",
        cycle: "H2 2026 Performance Cycle",
        reviewerName: "Elena Vance",
        reviewerTitle: "VP of Engineering",
        rating: 4.5,
        status: "Self-Review Due",
        summary: "Consistent technical leadership across frontend architecture.",
        submittedAt: "2026-12-18",
      },
    ];

    this.onboardingCases = [
      {
        id: "ob-1",
        employeeName: "Hannah Brooks",
        employeeCode: "PC-1071",
        title: "People Partner",
        department: "People Operations",
        type: "Onboarding",
        targetDate: "2026-12-30",
        items: [
          { id: "obi-1", title: "Verify I-9 & tax withholding forms", owner: "HR", completed: true, dueLabel: "Day 1" },
          { id: "obi-2", title: "Provision SSO & Google Workspace", owner: "IT", completed: false, dueLabel: "Day 1" },
        ],
      },
    ];

    this.documents = [
      {
        id: "doc-1",
        title: "PeopleCore Employee Handbook (2026 Edition)",
        category: "Policies",
        updatedAt: "2026-11-12",
        fileSize: "1.8 MB PDF",
        owner: "People Operations",
      },
      {
        id: "doc-5",
        title: "Payroll Compliance & Audit SOP",
        category: "Policies",
        updatedAt: "2026-12-01",
        fileSize: "950 KB PDF",
        owner: "Finance & Payroll",
        restrictedToRoles: ["hr_officer", "payroll_specialist", "administrator"],
      },
    ];

    this.auditLogs = [
      {
        id: "aud-1",
        actorName: "Priya Nair",
        actorRole: "payroll_specialist",
        action: "LOCKED_PAYROLL_RUN",
        targetEntity: "PayrollRun:pr-2026-11",
        timestamp: "2026-12-01 09:14:22 UTC",
        metadataBadge: "Payroll",
      },
      {
        id: "aud-2",
        actorName: "Elena Vance",
        actorRole: "manager",
        action: "APPROVED_LEAVE_REQUEST",
        targetEntity: "LeaveRequest:lv-202",
        timestamp: "2026-12-06 16:42:10 UTC",
        metadataBadge: "Leave",
      },
    ];
  }
}

export const db = new InMemoryRepository();
