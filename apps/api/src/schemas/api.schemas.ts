import { z } from "zod";

export const roleEnum = z.enum([
  "employee",
  "manager",
  "hr_officer",
  "payroll_specialist",
  "administrator",
]);

export const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(150),
  password: z.string().min(8).max(100),
  department: z.string().min(2).max(80).default("Engineering"),
  title: z.string().min(2).max(100).default("Team Member"),
  role: roleEnum.default("employee"),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

export const attendanceCorrectionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  requestedClockIn: z.string().min(4).max(10),
  requestedClockOut: z.string().min(4).max(10),
  reason: z.string().min(5).max(500),
});

export const createLeaveSchema = z
  .object({
    type: z.enum(["Annual", "Sick", "Personal", "Parental"]),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Start date must be YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "End date must be YYYY-MM-DD"),
    reason: z.string().min(5).max(500),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  });

export const reviewLeaveSchema = z.object({
  decision: z.enum(["Approved", "Rejected"]),
});

export const createSalaryComponentSchema = z.object({
  name: z.string().min(2).max(100),
  code: z.string().min(2).max(30),
  category: z.enum(["Earning", "Deduction", "Employer Contribution"]),
  calculationType: z.enum(["Fixed", "Percentage of Base"]),
  defaultValue: z.string().min(1).max(50),
  taxable: z.boolean().default(true),
});

export const updateGoalProgressSchema = z.object({
  progress: z.number().min(0).max(100),
});

export const selfReviewSchema = z.object({
  selfReflection: z.string().min(10).max(2000),
});

export const aiAssistantRequestSchema = z.object({
  prompt: z.string().min(2).max(1000),
  simulateError: z.boolean().optional(),
});

export const aiFeedbackSchema = z.object({
  messageId: z.string().min(1),
  feedback: z.enum(["up", "down"]),
  correctionNote: z.string().max(500).optional(),
});

export const aiApprovalDecisionSchema = z.object({
  decision: z.enum(["Approved", "Rejected"]),
});

export const changeRoleSchema = z.object({
  role: roleEnum,
});

export const clockSchema = z.object({
  idempotencyKey: z.string().min(4).max(128).optional(),
  shiftId: z.string().optional(),
  timezone: z.string().min(2).max(64).default("America/Los_Angeles"),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  clockTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
});

export const reviewCorrectionSchema = z.object({
  decision: z.enum(["Approved", "Rejected"]),
});

export const reviewLeaveWithIdempotencySchema = z.object({
  decision: z.enum(["Approved", "Rejected"]),
  idempotencyKey: z.string().min(4).max(128).optional(),
});

export const startLeaveWorkflowSchema = createLeaveSchema;

export const approveLeaveWorkflowSchema = z.object({
  decision: z.enum(["Approved", "Rejected"]),
  idempotencyKey: z.string().min(4).max(128).optional(),
  comment: z.string().max(300).optional(),
});

export const sandboxNotifySchema = z.object({
  recipientEmail: z.string().email(),
  subject: z.string().min(2).max(150),
  body: z.string().min(2).max(2000),
  kind: z.enum(["email", "calendar_invite"]).default("email"),
  eventStartIso: z.string().optional(),
  eventEndIso: z.string().optional(),
  idempotencyKey: z.string().min(4).max(128),
  simulateTransientFailure: z.boolean().optional(),
});

export const documentExportUrlSchema = z.object({
  documentId: z.string().min(1),
  mimeType: z.string().optional(),
  fileSizeBytes: z.number().int().positive().optional(),
});

export const bankExportSchema = z.object({
  payrollRunId: z.string().min(1),
  format: z.enum(["csv", "json"]).default("csv"),
  idempotencyKey: z.string().min(4).max(128),
});

export const mcpExecuteSchema = z.object({
  arguments: z.record(z.unknown()).default({}),
  humanApproved: z.boolean().optional(),
  idempotencyKey: z.string().optional(),
});

export const createEmployeeSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email().max(150),
  title: z.string().min(2).max(100),
  department: z.string().min(2).max(80),
  managerName: z.string().min(2).max(100).default("Elena Vance"),
  location: z.string().min(2).max(100).default("Remote"),
  employmentType: z.enum(["Full-Time", "Part-Time", "Contract"]).default("Full-Time"),
  role: roleEnum.default("employee"),
  baseSalary: z.number().nonnegative().default(95000),
});

export const offboardEmployeeSchema = z.object({
  lastWorkingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  reason: z.string().min(3).max(500),
});

export const executePayrollRunSchema = z.object({
  periodLabel: z.string().min(3).max(60),
  payDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pay date must be YYYY-MM-DD"),
  idempotencyKey: z.string().min(4).max(128).optional(),
});
