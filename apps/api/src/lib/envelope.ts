import { Response } from "express";
import { ApiEnvelope, PaginationMeta } from "../types/domain";

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  pagination: PaginationMeta | null = null
): Response {
  const requestId = (res.locals.requestId as string) || "unknown";
  const body: ApiEnvelope<T> = {
    success: true,
    data,
    error: null,
    requestId,
    pagination,
  };
  return res.status(statusCode).json(body);
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown
): Response {
  const requestId = (res.locals.requestId as string) || "unknown";
  const body: ApiEnvelope<null> = {
    success: false,
    data: null,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    requestId,
    pagination: null,
  };
  return res.status(statusCode).json(body);
}
