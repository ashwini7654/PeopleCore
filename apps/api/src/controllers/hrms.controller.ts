import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { attendanceEngineService } from "../services/attendance-engine.service";
import { hrmsService } from "../services/hrms.service";
import { leaveEngineService } from "../services/leave-engine.service";

export const hrmsController = {
  listEmployees(req: Request, res: Response, next: NextFunction) {
    try {
      const q = typeof req.query.q === "string" ? req.query.q : undefined;
      const department =
        typeof req.query.department === "string" ? req.query.department : undefined;
      const page = Number(req.query.page || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));
      const result = hrmsService.listEmployees(
        req.user!.employeeId,
        req.user!.role,
        q,
        department,
        page,
        limit
      );
      return sendSuccess(res, result.items, 200, result.pagination);
    } catch (err) {
      return next(err);
    }
  },

  getEmployeeById(req: Request, res: Response, next: NextFunction) {
    try {
      const emp = hrmsService.getEmployeeById(
        String(req.params.id),
        req.user!.employeeId,
        req.user!.role,
        req.user!.name
      );
      return sendSuccess(res, emp, 200);
    } catch (err) {
      return next(err);
    }
  },

  createEmployee(req: Request, res: Response, next: NextFunction) {
    try {
      const created = hrmsService.createEmployee(
        req.body,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  offboardEmployee(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = hrmsService.offboardEmployee(
        String(req.params.id),
        req.body,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  changeEmployeeRole(req: Request, res: Response, next: NextFunction) {
    try {
      const emp = hrmsService.changeEmployeeRole(
        String(req.params.id),
        req.body.role,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, emp, 200);
    } catch (err) {
      return next(err);
    }
  },

  listDepartments(_req: Request, res: Response) {
    return sendSuccess(res, hrmsService.listDepartments(), 200);
  },

  listRoles(_req: Request, res: Response) {
    return sendSuccess(res, hrmsService.listRoles(), 200);
  },

  listShifts(_req: Request, res: Response) {
    return sendSuccess(res, attendanceEngineService.listShifts(), 200);
  },

  listHolidays(_req: Request, res: Response) {
    return sendSuccess(res, attendanceEngineService.listHolidays(), 200);
  },

  listAttendance(req: Request, res: Response) {
    return sendSuccess(
      res,
      attendanceEngineService.listAttendance(req.user!.employeeId),
      200
    );
  },

  clock(req: Request, res: Response, next: NextFunction) {
    try {
      const result = attendanceEngineService.clockInOrOut(
        req.user!.employeeId,
        req.body
      );
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  submitCorrection(req: Request, res: Response, next: NextFunction) {
    try {
      const record = attendanceEngineService.submitCorrection(
        req.user!.employeeId,
        req.body
      );
      return sendSuccess(res, record, 201);
    } catch (err) {
      return next(err);
    }
  },

  reviewCorrection(req: Request, res: Response, next: NextFunction) {
    try {
      const record = attendanceEngineService.reviewCorrection(
        String(req.params.id),
        req.body.decision,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, record, 200);
    } catch (err) {
      return next(err);
    }
  },

  getLeave(req: Request, res: Response) {
    const data = leaveEngineService.getLeaveOverview(
      req.user!.employeeId,
      req.user!.role
    );
    return sendSuccess(res, data, 200);
  },

  createLeave(req: Request, res: Response, next: NextFunction) {
    try {
      const created = leaveEngineService.createLeaveRequest(
        req.user!.employeeId,
        req.user!.name,
        req.user!.department,
        req.body
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  reviewLeave(req: Request, res: Response, next: NextFunction) {
    try {
      const result = leaveEngineService.reviewLeaveRequest(
        String(req.params.id),
        req.body.decision,
        req.user!.name,
        req.user!.role,
        req.body.idempotencyKey
      );
      return sendSuccess(res, result.request, 200);
    } catch (err) {
      return next(err);
    }
  },

  listPayrollRuns(_req: Request, res: Response) {
    return sendSuccess(res, hrmsService.listPayrollRuns(), 200);
  },

  async executePayrollRun(req: Request, res: Response, next: NextFunction) {
    try {
      const headerKey =
        typeof req.headers["idempotency-key"] === "string"
          ? req.headers["idempotency-key"]
          : undefined;
      const result = await hrmsService.executePayrollRun(
        { ...req.body, idempotencyKey: req.body.idempotencyKey || headerKey },
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, result.run, result.deduplicated ? 200 : 201);
    } catch (err) {
      return next(err);
    }
  },

  approvePayrollRun(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = hrmsService.approvePayrollRun(
        String(req.params.id),
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  listSalaryComponents(_req: Request, res: Response) {
    return sendSuccess(res, hrmsService.listSalaryComponents(), 200);
  },

  createSalaryComponent(req: Request, res: Response, next: NextFunction) {
    try {
      const created = hrmsService.createSalaryComponent(
        req.body,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, created, 201);
    } catch (err) {
      return next(err);
    }
  },

  listPayslips(req: Request, res: Response) {
    return sendSuccess(
      res,
      hrmsService.listPayslips(req.user!.employeeId, req.user!.role, req.user!.name),
      200
    );
  },

  getPerformance(req: Request, res: Response) {
    return sendSuccess(res, hrmsService.getPerformance(req.user!.employeeId), 200);
  },

  updateGoalProgress(req: Request, res: Response, next: NextFunction) {
    try {
      const goal = hrmsService.updateGoalProgress(
        String(req.params.id),
        req.body.progress
      );
      return sendSuccess(res, goal, 200);
    } catch (err) {
      return next(err);
    }
  },

  submitSelfReview(req: Request, res: Response, next: NextFunction) {
    try {
      const review = hrmsService.submitSelfReview(
        req.user!.employeeId,
        req.body.selfReflection
      );
      return sendSuccess(res, review, 200);
    } catch (err) {
      return next(err);
    }
  },

  listOnboarding(_req: Request, res: Response) {
    return sendSuccess(res, hrmsService.listOnboardingCases(), 200);
  },

  toggleOnboardingItem(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = hrmsService.toggleOnboardingItem(
        String(req.params.caseId),
        String(req.params.itemId)
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  listDocuments(req: Request, res: Response) {
    const category =
      typeof req.query.category === "string" ? req.query.category : undefined;
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    return sendSuccess(
      res,
      hrmsService.listDocuments(req.user!.role, category, q),
      200
    );
  },

  getDocumentById(req: Request, res: Response, next: NextFunction) {
    try {
      const doc = hrmsService.getDocumentById(
        String(req.params.id),
        req.user!.role,
        req.user!.name
      );
      return sendSuccess(res, doc, 200);
    } catch (err) {
      return next(err);
    }
  },

  listAuditLogs(req: Request, res: Response) {
    const category =
      typeof req.query.category === "string" ? req.query.category : undefined;
    const q = typeof req.query.q === "string" ? req.query.q : undefined;
    const page = Number(req.query.page || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
    const result = hrmsService.listAuditLogs(category, q, page, limit);
    return sendSuccess(res, result.items, 200, result.pagination);
  },
};
