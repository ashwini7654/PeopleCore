import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../lib/config";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import { recordAuditEvent } from "../lib/security/access-control";
import { Role } from "../types/domain";

export interface JwtPayload {
  sub: string;
  employeeId: string;
  email: string;
  name: string;
  role: Role;
  department: string;
  type: "access" | "refresh";
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(new UnauthorizedError("Missing or invalid Authorization header."));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;
    if (decoded.type !== "access") {
      return next(new UnauthorizedError("Invalid token type."));
    }
    req.user = decoded;
    return next();
  } catch {
    return next(new UnauthorizedError("Invalid or expired access token."));
  }
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError("Authentication required."));
    }
    if (!allowedRoles.includes(req.user.role)) {
      recordAuditEvent({
        actorName: req.user.name,
        actorRole: req.user.role,
        action: "AUTHORIZATION_DENIED",
        targetEntity: `${req.method} ${req.originalUrl}`,
        metadataBadge: "Security",
      });
      return next(
        new ForbiddenError(
          `Role '${req.user.role}' is not authorized for this resource.`
        )
      );
    }
    return next();
  };
}
