import type { NextFunction, Request, Response } from 'express';
import { UserRole } from '../generated/prisma/client';
import { AppError } from './error.middleware';

export function authorizeRoles(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required.'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'You do not have permission to perform this action.'));
      return;
    }

    next();
  };
}
