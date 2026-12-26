import cors from "cors";
import express from "express";
import helmet from "helmet";
import { config } from "./lib/config";
import { checkDatabaseHealth } from "./lib/db";
import { sendSuccess } from "./lib/envelope";
import { apiMetrics } from "./lib/metrics";
import { checkRedisHealth } from "./lib/redis";
import { globalErrorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestIdMiddleware } from "./middleware/request-id";
import { aiRouter } from "./routes/ai.routes";
import { authRouter } from "./routes/auth.routes";
import { hrmsRouter } from "./routes/hrms.routes";
import { integrationsRouter } from "./routes/integrations.routes";
import { mcpRouter } from "./routes/mcp.routes";
import { workflowRouter } from "./routes/workflow.routes";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: config.corsOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(requestIdMiddleware);

  // Health & Readiness
  app.get("/health", (_req, res) => {
    return sendSuccess(res, { status: "ok", service: "peoplecore-api" }, 200);
  });

  app.get("/ready", async (_req, res) => {
    const [database, redis] = await Promise.all([
      checkDatabaseHealth(),
      checkRedisHealth(),
    ]);
    return sendSuccess(
      res,
      {
        status: "ready",
        store: database.mode,
        database,
        redis,
      },
      200
    );
  });

  app.get("/metrics", (_req, res) => {
    return sendSuccess(res, apiMetrics.snapshot(), 200);
  });

  // API v1 routes
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/ai", aiRouter);
  app.use("/api/v1/workflows", workflowRouter);
  app.use("/api/v1/integrations", integrationsRouter);
  app.use("/api/v1/mcp", mcpRouter);
  app.use("/api/v1", hrmsRouter);

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
