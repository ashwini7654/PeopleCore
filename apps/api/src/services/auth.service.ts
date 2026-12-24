import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt, { SignOptions } from "jsonwebtoken";
import { config } from "../lib/config";
import { ConflictError, UnauthorizedError } from "../lib/errors";
import { JwtPayload } from "../middleware/auth";
import { db } from "../repositories/memory-store";
import { AuthUserRecord, Role, SafeUser } from "../types/domain";

function toSafeUser(user: AuthUserRecord): SafeUser {
  return {
    id: user.id,
    employeeId: user.employeeId,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    title: user.title,
  };
}

function issueTokens(user: AuthUserRecord) {
  const accessPayload: JwtPayload = {
    sub: user.id,
    employeeId: user.employeeId,
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    type: "access",
  };
  const refreshPayload = {
    ...accessPayload,
    type: "refresh" as const,
    jti: crypto.randomUUID(),
  };

  const accessToken = jwt.sign(
    accessPayload,
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn } as SignOptions
  );
  const refreshToken = jwt.sign(
    refreshPayload,
    config.jwtRefreshSecret,
    { expiresIn: config.jwtRefreshExpiresIn } as SignOptions
  );

  db.refreshTokens.add(refreshToken);
  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: {
    name: string;
    email: string;
    password: string;
    department: string;
    title: string;
    role: Role;
  }) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const exists = db.users.some((u) => u.email.toLowerCase() === normalizedEmail);
    if (exists) {
      throw new ConflictError("An account with this email already exists.");
    }

    const passwordHash = await bcrypt.hash(input.password, 8);
    const id = `usr-${Date.now()}`;
    const employeeId = `emp-${Date.now()}`;

    const newUser: AuthUserRecord = {
      id,
      employeeId,
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: input.role,
      department: input.department,
      title: input.title,
    };

    db.users.push(newUser);
    db.employees.push({
      id: employeeId,
      employeeCode: `PC-${Math.floor(2000 + Math.random() * 7000)}`,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      title: newUser.title,
      department: newUser.department,
      managerName: "Elena Vance",
      location: "Remote",
      employmentType: "Full-Time",
      status: "Onboarding",
      joinedAt: new Date().toISOString().slice(0, 10),
      phone: "+1 (555) 010-0000",
    });

    const tokens = issueTokens(newUser);
    return { user: toSafeUser(newUser), ...tokens };
  },

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password.");
    }

    const tokens = issueTokens(user);
    return { user: toSafeUser(user), ...tokens };
  },

  refresh(refreshToken: string) {
    if (!db.refreshTokens.has(refreshToken)) {
      throw new UnauthorizedError("Refresh token has been revoked or is invalid.");
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(refreshToken, config.jwtRefreshSecret) as JwtPayload;
    } catch {
      db.refreshTokens.delete(refreshToken);
      throw new UnauthorizedError("Invalid or expired refresh token.");
    }

    if (decoded.type !== "refresh") {
      throw new UnauthorizedError("Invalid token type.");
    }

    const user = db.users.find((u) => u.id === decoded.sub);
    if (!user) {
      throw new UnauthorizedError("User no longer exists.");
    }

    // Rotate refresh token
    db.refreshTokens.delete(refreshToken);
    const tokens = issueTokens(user);
    return { user: toSafeUser(user), ...tokens };
  },

  logout(refreshToken?: string) {
    if (refreshToken) {
      db.refreshTokens.delete(refreshToken);
    }
  },

  me(userId: string): SafeUser {
    const user = db.users.find((u) => u.id === userId);
    if (!user) {
      throw new UnauthorizedError("User not found.");
    }
    return toSafeUser(user);
  },
};
