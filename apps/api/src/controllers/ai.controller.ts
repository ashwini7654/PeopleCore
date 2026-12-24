import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { aiService } from "../services/ai/ai.service";

export const aiController = {
  async assistant(req: Request, res: Response, next: NextFunction) {
    try {
      const correlationId = (res.locals.requestId as string) || "unknown";
      const entry = await aiService.askAssistant({
        userId: req.user!.sub,
        userName: req.user!.name,
        role: req.user!.role,
        prompt: req.body.prompt,
        correlationId,
        simulateError: req.body.simulateError,
      });
      return sendSuccess(res, entry, 200);
    } catch (err) {
      return next(err);
    }
  },

  history(req: Request, res: Response) {
    const items = aiService.getHistory(req.user!.sub);
    return sendSuccess(res, items, 200);
  },

  feedback(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = aiService.submitFeedback(
        req.user!.sub,
        req.body.messageId,
        req.body.feedback,
        req.body.correctionNote
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },

  listApprovals(_req: Request, res: Response) {
    return sendSuccess(res, aiService.listApprovals(), 200);
  },

  decideApproval(req: Request, res: Response, next: NextFunction) {
    try {
      const updated = aiService.decideApproval(
        String(req.params.id),
        req.body.decision,
        req.user!.name,
        req.user!.role
      );
      return sendSuccess(res, updated, 200);
    } catch (err) {
      return next(err);
    }
  },
};
