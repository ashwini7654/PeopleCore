import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { UnauthorizedError } from "../lib/errors";
import { recordAuditEvent } from "../lib/security/access-control";
import { verifyWebhookSignature } from "../lib/security/webhook";
import { bankExportService } from "../services/integrations/bank-export.service";
import { documentStorageService } from "../services/integrations/document-storage.service";
import { emailCalendarService } from "../services/integrations/email-calendar.service";

export const integrationsController = {
  async notify(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await emailCalendarService.sendSandboxNotification(
        req.body,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  exportDocumentUrl(req: Request, res: Response, next: NextFunction) {
    try {
      const result = documentStorageService.createMockSignedUrl({
        documentId: req.body.documentId,
        mimeType: req.body.mimeType,
        fileSizeBytes: req.body.fileSizeBytes,
        actorName: req.user!.name,
        actorRole: req.user!.role,
      });
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  exportBankFile(req: Request, res: Response, next: NextFunction) {
    try {
      const result = bankExportService.generateMockBankExport({
        payrollRunId: req.body.payrollRunId,
        format: req.body.format,
        idempotencyKey: req.body.idempotencyKey,
        actorName: req.user!.name,
        actorRole: req.user!.role,
      });
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  handleWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const signature = req.header("x-webhook-signature");
      const valid = verifyWebhookSignature(req.body, signature);
      if (!valid) {
        return next(new UnauthorizedError("Invalid or missing webhook signature."));
      }

      const eventType =
        typeof req.body?.event === "string" ? req.body.event : "unknown_event";

      recordAuditEvent({
        actorName: "WebhookCallback",
        actorRole: "administrator",
        action: `WEBHOOK_EVENT_RECEIVED:${eventType}`,
        targetEntity: `Source:${req.body?.source ?? "sandbox"}`,
        metadataBadge: "Integrations",
      });

      return sendSuccess(
        res,
        { accepted: true, event: eventType, mode: "SANDBOX_MOCK" },
        200
      );
    } catch (err) {
      return next(err);
    }
  },
};
