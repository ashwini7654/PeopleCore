import { Router } from "express";
import { aiController } from "../controllers/ai.controller";
import { authenticate, requireRole } from "../middleware/auth";
import { createAIRateLimiter } from "../middleware/rate-limit";
import { validateBody } from "../middleware/validate";
import {
  aiApprovalDecisionSchema,
  aiAssistantRequestSchema,
  aiFeedbackSchema,
} from "../schemas/api.schemas";
import { HR_PAYROLL_ADMIN_ROLES } from "../types/domain";

export const aiRouter = Router();

aiRouter.use(authenticate);
aiRouter.use(createAIRateLimiter());

aiRouter.post("/assistant", validateBody(aiAssistantRequestSchema), aiController.assistant);
aiRouter.get("/history", aiController.history);
aiRouter.post("/feedback", validateBody(aiFeedbackSchema), aiController.feedback);
aiRouter.get("/approvals", aiController.listApprovals);
aiRouter.post(
  "/approvals/:id/decision",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  validateBody(aiApprovalDecisionSchema),
  aiController.decideApproval
);
