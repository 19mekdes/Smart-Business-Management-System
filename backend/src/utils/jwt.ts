import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { UserRole } from '../generated/prisma/client';
import { AppError } from '../middlewares/error.middleware';
import type { JwtUserPayload } from '../modules/auth/auth.types';

const VALID_ROLES = new Set<string>(Object.values(UserRole));

export function signAccessToken(payload: JwtUserPayload): string {
  const tokenPayload: JwtUserPayload = {
    userId: payload.userId,
    shopId: payload.shopId,
    role: payload.role,
  };

  return jwt.sign(tokenPayload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): JwtUserPayload {
  try {
    const decoded = jwt.verify(token, env.jwtSecret);

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.userId !== 'string' ||
      typeof decoded.shopId !== 'string' ||
      typeof decoded.role !== 'string' ||
      !VALID_ROLES.has(decoded.role)
    ) {
      throw new AppError(401, 'Invalid authentication token payload.');
    }

    return {
      userId: decoded.userId,
      shopId: decoded.shopId,
      role: decoded.role as UserRole,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(401, 'Invalid or expired authentication token.');
  }
}
