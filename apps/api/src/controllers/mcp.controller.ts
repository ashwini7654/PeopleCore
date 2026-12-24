import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { mcpToolRegistry } from "../services/ai/mcp/tool-registry.service";

export const mcpController = {
  listTools(_req: Request, res: Response) {
    return sendSuccess(res, mcpToolRegistry.listManifests(), 200);
  },

  async executeTool(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await mcpToolRegistry.executeTool({
        toolName: String(req.params.name),
        arguments: req.body.arguments || {},
        humanApproved: req.body.humanApproved,
        idempotencyKey: req.body.idempotencyKey,
        userId: req.user!.sub,
        employeeId: req.user!.employeeId,
        userName: req.user!.name,
        role: req.user!.role,
      });
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },
};
