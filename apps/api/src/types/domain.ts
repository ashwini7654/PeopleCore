export type Role =
  | "employee"
  | "manager"
  | "hr_officer"
  | "payroll_specialist"
  | "administrator";

export const ALL_ROLES: Role[] = [
  "employee",
  "manager",
  "hr_officer",
  "payroll_specialist",
  "administrator",
];

export const HR_PAYROLL_ADMIN_ROLES: Role[] = [
  "hr_officer",
  "payroll_specialist",
  "administrator",
];

export const MANAGER_AND_ADMIN_ROLES: Role[] = [
  "manager",
  "hr_officer",
  "administrator",
];

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T | null;
  error: {
    code: string;
    message: string;
    details?: unknown;
  } | null;
  requestId: string;
  pagination: PaginationMeta | null;
}

export interface AuthUserRecord {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  department: string;
  title: string;
}

export interface SafeUser {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: Role;
  department: string;
  title: string;
}

export interface Department {
  id: string;
  name: string;
  headName: string;
  headTitle: string;
  memberCount: number;
  location: string;
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  department: string;
  managerName: string;
  location: string;
  employmentType: "Full-Time" | "Part-Time" | "Contract";
  status: "Active" | "On Leave" | "Onboarding" | "Offboarding" | "Inactive";
  joinedAt: string;
  phone: string;
  baseSalary?: number;
}

export interface ShiftRosterEntry {
  id: string;
  shiftName: string;
  team: string;
  startTime: string;
  endTime: string;
  days: string;
  isOvernight: boolean;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  shiftName: string;
  timezone?: string;
  isOvernight?: boolean;
  isHoliday?: boolean;
  clockIn: string | null;
  clockOut: string | null;
  durationMinutes?: number;
  totalHours: string;
  status: "Present" | "Late" | "On Leave" | "Correction Pending" | "Weekend" | "Holiday";
  idempotencyKey?: string;
  notes?: string;
}

export interface HolidayEntry {
  date: string;
  name: string;
}

export type LeaveType = "Annual" | "Sick" | "Personal" | "Parental";

export interface LeaveBalance {
  type: LeaveType;
  totalDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  type: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  excludedHolidayDates?: string[];
  reason: string;
  status: "Pending" | "Pending HR Escalation" | "Approved" | "Rejected";
  requiresHrEscalation?: boolean;
  managerApprovedBy?: string;
  hrApprovedBy?: string;
  balanceDeducted?: boolean;
  approvalIdempotencyKeys?: string[];
  submittedAt: string;
  reviewedBy?: string;
}

export interface PayrollRun {
  id: string;
  periodLabel: string;
  payDate: string;
  employeeCount: number;
  grossTotal: number;
  deductionsTotal: number;
  netTotal: number;
  status: "Processed" | "Pending Approval" | "Locked" | "Draft";
  idempotencyKey?: string;
}

export interface SalaryComponent {
  id: string;
  name: string;
  code: string;
  category: "Earning" | "Deduction" | "Employer Contribution";
  calculationType: "Fixed" | "Percentage of Base";
  defaultValue: string;
  taxable: boolean;
  status: "Active" | "Locked";
}

export interface PayslipLineItem {
  label: string;
  amount: number;
  category: "earning" | "deduction" | "tax";
}

export interface Payslip {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  title: string;
  periodLabel: string;
  payDate: string;
  grossPay: number;
  totalDeductions: number;
  netPay: number;
  currency: string;
  lineItems: PayslipLineItem[];
}

export interface PerformanceGoal {
  id: string;
  employeeId: string;
  title: string;
  category: "Delivery" | "Growth" | "Leadership" | "Collaboration";
  progress: number;
  dueDate: string;
  status: "On Track" | "At Risk" | "Completed";
}

export interface PerformanceReview {
  id: string;
  employeeId: string;
  cycle: string;
  reviewerName: string;
  reviewerTitle: string;
  rating: number;
  status: "Completed" | "Self-Review Due" | "Scheduled";
  summary: string;
  selfReflection?: string;
  submittedAt: string;
}

export interface OnboardingChecklistItem {
  id: string;
  title: string;
  owner: "HR" | "IT" | "Employee" | "Manager";
  completed: boolean;
  dueLabel: string;
}

export interface OnboardingCase {
  id: string;
  employeeName: string;
  employeeCode: string;
  title: string;
  department: string;
  type: "Onboarding" | "Offboarding";
  targetDate: string;
  items: OnboardingChecklistItem[];
}

export interface DocumentItem {
  id: string;
  title: string;
  category: "Policies" | "Contracts" | "Tax Forms";
  updatedAt: string;
  fileSize: string;
  owner: string;
  restrictedToRoles?: Role[];
  isDeleted?: boolean;
  isRevoked?: boolean;
}

export interface AIApprovalRequest {
  id: string;
  proposedAction: string;
  summary: string;
  requestedBy: string;
  requestedByRole: Role;
  status: "Pending" | "Approved" | "Rejected";
  approvedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: Role;
  action: string;
  targetEntity: string;
  timestamp: string;
  metadataBadge: string;
}

export interface AISourceCitation {
  title: string;
  section: string;
  excerpt: string;
}

export interface AIHistoryEntry {
  id: string;
  userId: string;
  role: Role;
  prompt: string;
  answer: string;
  sources: AISourceCitation[];
  promptVersion: string;
  model: string;
  createdAt: string;
  feedback?: "up" | "down" | null;
  correctionNote?: string;
}

export interface AIRequestMetadata {
  correlationId: string;
  promptVersion: string;
  model: string;
  latencyMs: number;
  outcome: "success" | "fallback" | "error";
  userId: string;
  role: Role;
  timestamp: string;
}
