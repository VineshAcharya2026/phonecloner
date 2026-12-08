import type { Request, Response, NextFunction } from 'express';
import * as authService from '../services/authService.js';

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    res.status(201).json(await authService.registerUser({ ...req.body, req }));
  } catch (err) {
    next(err);
  }
}

export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    res.json(await authService.loginWithPassword(email, password, req));
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await authService.refreshSession(req.body.refreshToken, req));
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    await authService.logout(req.body.refreshToken, req.user!.id, req);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function me(req: Request, res: Response, next: NextFunction) {
  try {
    res.json(await authService.getProfile(req.user!.id));
  } catch (err) {
    next(err);
  }
}
