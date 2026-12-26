import { Router } from "express";
import { hrmsController } from "../controllers/hrms.controller";
import { authenticate, requireRole } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import {
  attendanceCorrectionSchema,
  changeRoleSchema,
  clockSchema,
  createEmployeeSchema,
  createLeaveSchema,
  createSalaryComponentSchema,
  executePayrollRunSchema,
  offboardEmployeeSchema,
  reviewCorrectionSchema,
  reviewLeaveWithIdempotencySchema,
  selfReviewSchema,
  updateGoalProgressSchema,
} from "../schemas/api.schemas";
import { HR_PAYROLL_ADMIN_ROLES, MANAGER_AND_ADMIN_ROLES } from "../types/domain";

export const hrmsRouter = Router();

hrmsRouter.use(authenticate);

// Directory & Org
hrmsRouter.get("/employees", hrmsController.listEmployees);
hrmsRouter.post(
  "/employees",
  requireRole("hr_officer", "administrator"),
  validateBody(createEmployeeSchema),
  hrmsController.createEmployee
);
hrmsRouter.get("/employees/:id", hrmsController.getEmployeeById);
hrmsRouter.post(
  "/employees/:id/offboard",
  requireRole("hr_officer", "administrator"),
  validateBody(offboardEmployeeSchema),
  hrmsController.offboardEmployee
);
hrmsRouter.patch(
  "/employees/:id/role",
  requireRole("hr_officer", "administrator"),
  validateBody(changeRoleSchema),
  hrmsController.changeEmployeeRole
);
hrmsRouter.get("/departments", hrmsController.listDepartments);
hrmsRouter.get("/roles", hrmsController.listRoles);

// Attendance & Shifts
hrmsRouter.get("/shifts", hrmsController.listShifts);
hrmsRouter.get("/attendance/holidays", hrmsController.listHolidays);
hrmsRouter.get("/attendance", hrmsController.listAttendance);
hrmsRouter.post("/attendance/clock", validateBody(clockSchema), hrmsController.clock);
hrmsRouter.post(
  "/attendance/corrections",
  validateBody(attendanceCorrectionSchema),
  hrmsController.submitCorrection
);
hrmsRouter.patch(
  "/attendance/corrections/:id/review",
  requireRole(...MANAGER_AND_ADMIN_ROLES),
  validateBody(reviewCorrectionSchema),
  hrmsController.reviewCorrection
);

// Leave
hrmsRouter.get("/leave", hrmsController.getLeave);
hrmsRouter.post("/leave", validateBody(createLeaveSchema), hrmsController.createLeave);
hrmsRouter.patch(
  "/leave/:id/review",
  requireRole(...MANAGER_AND_ADMIN_ROLES),
  validateBody(reviewLeaveWithIdempotencySchema),
  hrmsController.reviewLeave
);

// Payroll & Payslips
hrmsRouter.get(
  "/payroll/runs",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  hrmsController.listPayrollRuns
);
hrmsRouter.post(
  "/payroll/runs",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  validateBody(executePayrollRunSchema),
  hrmsController.executePayrollRun
);
hrmsRouter.post(
  "/payroll/runs/:id/approve",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  hrmsController.approvePayrollRun
);
hrmsRouter.get(
  "/payroll/components",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  hrmsController.listSalaryComponents
);
hrmsRouter.post(
  "/payroll/components",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  validateBody(createSalaryComponentSchema),
  hrmsController.createSalaryComponent
);
hrmsRouter.get("/payslips", hrmsController.listPayslips);

// Performance
hrmsRouter.get("/performance", hrmsController.getPerformance);
hrmsRouter.patch(
  "/performance/goals/:id",
  validateBody(updateGoalProgressSchema),
  hrmsController.updateGoalProgress
);
hrmsRouter.post(
  "/performance/self-review",
  validateBody(selfReviewSchema),
  hrmsController.submitSelfReview
);

// Onboarding & Documents
hrmsRouter.get("/onboarding", hrmsController.listOnboarding);
hrmsRouter.patch(
  "/onboarding/:caseId/items/:itemId/toggle",
  hrmsController.toggleOnboardingItem
);
hrmsRouter.get("/documents", hrmsController.listDocuments);
hrmsRouter.get("/documents/:id", hrmsController.getDocumentById);

// Audit Logs (restricted to HR / Payroll / Admin)
hrmsRouter.get(
  "/audit-logs",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  hrmsController.listAuditLogs
);
