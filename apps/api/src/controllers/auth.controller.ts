import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../lib/envelope";
import { authService } from "../services/auth.service";

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.register(req.body);
      return sendSuccess(res, result, 201);
    } catch (err) {
      return next(err);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await authService.login(req.body.email, req.body.password);
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  refresh(req: Request, res: Response, next: NextFunction) {
    try {
      const result = authService.refresh(req.body.refreshToken);
      return sendSuccess(res, result, 200);
    } catch (err) {
      return next(err);
    }
  },

  logout(req: Request, res: Response, next: NextFunction) {
    try {
      authService.logout(req.body?.refreshToken);
      return sendSuccess(res, { loggedOut: true }, 200);
    } catch (err) {
      return next(err);
    }
  },

  me(req: Request, res: Response, next: NextFunction) {
    try {
      const user = authService.me(req.user!.sub);
      return sendSuccess(res, user, 200);
    } catch (err) {
      return next(err);
    }
  },
};
