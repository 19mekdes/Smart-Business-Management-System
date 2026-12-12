import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../config/database';
import { ShopStatus, UserStatus } from '../generated/prisma/client';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from './error.middleware';

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authentication token is required.');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, 'Authentication token is required.');
    }

    const tokenPayload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: tokenPayload.userId },
      select: {
        id: true,
        shopId: true,
        role: true,
        status: true,
        shop: {
          select: {
            status: true,
          },
        },
      },
    });

    if (!user) {
      throw new AppError(401, 'Authenticated user was not found.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new AppError(403, 'Your account is inactive. Please contact your shop administrator.');
    }

    if (user.shop.status !== ShopStatus.ACTIVE) {
      throw new AppError(403, 'Your shop account is currently inactive or suspended.');
    }

    // Always bind tenant context from the authenticated user's PostgreSQL record
    req.user = {
      userId: user.id,
      shopId: user.shopId,
      role: user.role,
    };

    next();
  } catch (error) {
    next(error);
  }
}
