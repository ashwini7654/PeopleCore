export type UserRole =
  | "Employee"
  | "Manager"
  | "HR Officer"
  | "Payroll Specialist"
  | "Administrator";

export const ALL_ROLES: UserRole[] = [
  "Employee",
  "Manager",
  "HR Officer",
  "Payroll Specialist",
  "Administrator",
];

export const PAYROLL_ADMIN_ROLES: UserRole[] = [
  "HR Officer",
  "Payroll Specialist",
  "Administrator",
];

export const HR_ADMIN_ROLES: UserRole[] = [
  "HR Officer",
  "Payroll Specialist",
  "Administrator",
];

export interface AuthUser {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  title: string;
  avatarInitials: string;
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
  role: UserRole;
  title: string;
  department: string;
  managerName: string;
  location: string;
  employmentType: "Full-Time" | "Part-Time" | "Contract";
  status: "Active" | "On Leave" | "Onboarding";
  joinedAt: string;
  avatarInitials: string;
  phone: string;
}

export interface ShiftSchedule {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  workDays: string[];
  timezone: string;
  isOvernight?: boolean;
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
  clockIn: string | null;
  clockOut: string | null;
  totalHours: string;
  status: "Present" | "Late" | "On Leave" | "Correction Pending" | "Weekend";
  notes?: string;
}

export interface AttendanceCorrectionInput {
  date: string;
  requestedClockIn: string;
  requestedClockOut: string;
  reason: string;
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
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  submittedAt: string;
  reviewedBy?: string;
}

export interface CreateLeaveRequestInput {
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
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
  title: string;
  category: "Delivery" | "Growth" | "Leadership" | "Collaboration";
  progress: number;
  dueDate: string;
  status: "On Track" | "At Risk" | "Completed";
}

export interface PerformanceReview {
  id: string;
  cycle: string;
  reviewerName: string;
  reviewerTitle: string;
  rating: number;
  status: "Completed" | "Self-Review Due" | "Scheduled";
  summary: string;
  submittedAt: string;
}

export interface NotificationPreferences {
  emailLeaveUpdates: boolean;
  emailPayslipReady: boolean;
  emailReviewReminders: boolean;
  inAppShiftAlerts: boolean;
  weeklyDigest: boolean;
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

export type DocumentCategory = "Policies" | "Contracts" | "Tax Forms";

export interface DocumentItem {
  id: string;
  title: string;
  category: DocumentCategory;
  updatedAt: string;
  fileSize: string;
  owner: string;
  restrictedToRoles?: UserRole[];
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetEntity: string;
  timestamp: string;
  metadataBadge: string;
}

export interface AppNotification {
  id: string;
  title: string;
  timeAgo: string;
  unread: boolean;
}

export interface AISourceReference {
  title: string;
  section: string;
  excerpt: string;
}

export interface AIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  sources?: AISourceReference[];
  feedback?: "up" | "down" | null;
  correctionNote?: string;
  isError?: boolean;
}
