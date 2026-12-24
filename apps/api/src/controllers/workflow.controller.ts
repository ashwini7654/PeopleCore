import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { leaveWorkflowService } from "../services/ai/workflows/leave-workflow.service";

export const workflowController = {
  startLeaveWorkflow(req: Request, res: Response, next: NextFunction) {
    try {
      const state = leaveWorkflowService.startWorkflow({
        employeeId: req.user!.employeeId,
        employeeName: req.user!.name,
        department: req.user!.department,
        type: req.body.type,
        startDate: req.body.startDate,
        endDate: req.body.endDate,
        reason: req.body.reason,
      });
      return sendSuccess(res, state, state.status === "REJECTED" ? 200 : 201);
    } catch (err) {
      return next(err);
    }
  },

  getLeaveWorkflow(req: Request, res: Response, next: NextFunction) {
    try {
      const state = leaveWorkflowService.getWorkflow(String(req.params.id));
      return sendSuccess(res, state, 200);
    } catch (err) {
      return next(err);
    }
  },

  approveLeaveWorkflow(req: Request, res: Response, next: NextFunction) {
    try {
      const result = leaveWorkflowService.approveOrRejectWorkflow({
        id: String(req.params.id),
        decision: req.body.decision,
        approverName: req.user!.name,
        approverRole: req.user!.role,
        idempotencyKey: req.body.idempotencyKey,
        comment: req.body.comment,
      });
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },
};
