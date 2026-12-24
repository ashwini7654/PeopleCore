import { Router } from "express";
import { mcpController } from "../controllers/mcp.controller";
import { authenticate } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { mcpExecuteSchema } from "../schemas/api.schemas";

export const mcpRouter = Router();

mcpRouter.use(authenticate);

mcpRouter.get("/tools", mcpController.listTools);
mcpRouter.post(
  "/tools/:name/execute",
  validateBody(mcpExecuteSchema),
  mcpController.executeTool
);
