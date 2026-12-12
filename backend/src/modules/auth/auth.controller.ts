import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import * as authService from './auth.service';
import { loginSchema, registerSchema } from './auth.validation';

export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validatedInput = registerSchema.parse(req.body);
    const result = await authService.registerShopOwner(validatedInput);

    res.status(201).json({
      success: true,
      message: 'Shop and owner registered successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const validatedInput = loginSchema.parse(req.body);
    const result = await authService.loginUser(validatedInput);

    res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const result = await authService.getCurrentUser(req.user);

    res.status(200).json({
      success: true,
      message: 'Authenticated user profile retrieved.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
