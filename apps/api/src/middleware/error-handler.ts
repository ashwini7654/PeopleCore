import { NextFunction, Request, Response } from "express";
import { sendError } from "../lib/envelope";
import { AppError } from "../lib/errors";
import { logger } from "../lib/logger";

export function notFoundHandler(_req: Request, res: Response) {
  return sendError(res, 404, "NOT_FOUND", "The requested endpoint does not exist.");
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  const requestId = (res.locals.requestId as string) || "unknown";

  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  logger.error("unhandled_error", {
    requestId,
    errorName: err instanceof Error ? err.name : "UnknownError",
  });

  // Never expose stack traces or internal details
  return sendError(
    res,
    500,
    "INTERNAL_SERVER_ERROR",
    "An unexpected error occurred."
  );
}
