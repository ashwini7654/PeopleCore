import { Router } from "express";
import { aiController } from "../controllers/ai.controller";
import { authenticate } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { aiAssistantRequestSchema, aiFeedbackSchema } from "../schemas/api.schemas";

export const aiRouter = Router();

aiRouter.use(authenticate);

aiRouter.post("/assistant", validateBody(aiAssistantRequestSchema), aiController.assistant);
aiRouter.get("/history", aiController.history);
aiRouter.post("/feedback", validateBody(aiFeedbackSchema), aiController.feedback);
