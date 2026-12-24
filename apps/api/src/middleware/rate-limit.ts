import { NextFunction, Request, Response } from "express";
import { sendError } from "../lib/envelope";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function resetAIRateLimiter() {
  buckets.clear();
}

export function createAIRateLimiter(
  maxRequests = Number(process.env.AI_RATE_LIMIT_MAX || 20),
  windowMs = 60_000
) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.user?.sub || req.ip || "anonymous";
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || now >= existing.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (existing.count >= maxRequests) {
      return sendError(
        res,
        429,
        "RATE_LIMIT_EXCEEDED",
        "Too many AI requests. Please wait before trying again."
      );
    }

    existing.count += 1;
    return next();
  };
}
