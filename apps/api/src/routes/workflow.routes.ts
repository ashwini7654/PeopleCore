import { Router } from "express";
import { workflowController } from "../controllers/workflow.controller";
import { authenticate, requireRole } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import {
  approveLeaveWorkflowSchema,
  startLeaveWorkflowSchema,
} from "../schemas/api.schemas";
import { MANAGER_AND_ADMIN_ROLES } from "../types/domain";

export const workflowRouter = Router();

workflowRouter.use(authenticate);

workflowRouter.post(
  "/leave/start",
  validateBody(startLeaveWorkflowSchema),
  workflowController.startLeaveWorkflow
);
workflowRouter.get("/leave/:id", workflowController.getLeaveWorkflow);
workflowRouter.post(
  "/leave/:id/approve",
  requireRole(...MANAGER_AND_ADMIN_ROLES),
  validateBody(approveLeaveWorkflowSchema),
  workflowController.approveLeaveWorkflow
);
