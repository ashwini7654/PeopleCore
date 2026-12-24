import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { logger } from "../lib/logger";
import { apiMetrics } from "../lib/metrics";

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incomingId = req.header("x-request-id");
  const requestId =
    incomingId && incomingId.trim().length > 0
      ? incomingId.trim()
      : crypto.randomUUID();

  res.locals.requestId = requestId;
  res.setHeader("x-request-id", requestId);

  const startedAt = Date.now();
  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    apiMetrics.recordHttpRequest(res.statusCode, durationMs);
    logger.info("http_request", {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}
