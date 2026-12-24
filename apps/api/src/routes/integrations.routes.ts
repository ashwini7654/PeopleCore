import { Router } from "express";
import { integrationsController } from "../controllers/integrations.controller";
import { authenticate, requireRole } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import {
  bankExportSchema,
  documentExportUrlSchema,
  sandboxNotifySchema,
} from "../schemas/api.schemas";
import { HR_PAYROLL_ADMIN_ROLES } from "../types/domain";

export const integrationsRouter = Router();

// Inbound signed webhook callback (verified via HMAC-SHA256)
integrationsRouter.post("/webhooks/hr-event", integrationsController.handleWebhook);

integrationsRouter.use(authenticate);

integrationsRouter.post(
  "/notify",
  validateBody(sandboxNotifySchema),
  integrationsController.notify
);
integrationsRouter.post(
  "/documents/export-url",
  validateBody(documentExportUrlSchema),
  integrationsController.exportDocumentUrl
);
integrationsRouter.post(
  "/payroll/bank-export",
  requireRole(...HR_PAYROLL_ADMIN_ROLES),
  validateBody(bankExportSchema),
  integrationsController.exportBankFile
);
