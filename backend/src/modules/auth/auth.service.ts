import { prisma } from '../../config/database';
import {
  ShopStatus,
  UserRole,
  UserStatus,
  type Shop,
  type User,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { signAccessToken } from '../../utils/jwt';
import { hashPassword, verifyPassword } from '../../utils/password';
import type {
  AuthResponseData,
  CurrentUserResponseData,
  JwtUserPayload,
  SafeShopInfo,
  SafeUserInfo,
} from './auth.types';
import type { LoginInput, RegisterInput } from './auth.validation';

function toSafeShop(shop: Shop): SafeShopInfo {
  return {
    id: shop.id,
    shopName: shop.shopName,
    email: shop.email,
    phone: shop.phone,
    address: shop.address,
    status: shop.status,
    createdAt: shop.createdAt,
    updatedAt: shop.updatedAt,
  };
}

function toSafeUser(user: User): SafeUserInfo {
  return {
    id: user.id,
    shopId: user.shopId,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function registerShopOwner(input: RegisterInput): Promise<AuthResponseData> {
  const [existingUser, existingShop] = await Promise.all([
    prisma.user.findUnique({ where: { email: input.email }, select: { id: true } }),
    prisma.shop.findUnique({ where: { email: input.email }, select: { id: true } }),
  ]);

  if (existingUser || existingShop) {
    throw new AppError(409, 'An account or shop with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);

  const { shop, owner } = await prisma.$transaction(async (tx) => {
    const createdShop = await tx.shop.create({
      data: {
        shopName: input.shopName,
        email: input.email,
        phone: input.phone,
        address: input.address || null,
        status: ShopStatus.ACTIVE,
      },
    });

    const createdOwner = await tx.user.create({
      data: {
        shopId: createdShop.id,
        fullName: input.ownerName,
        email: input.email,
        password: passwordHash,
        phone: input.phone,
        role: UserRole.OWNER,
        status: UserStatus.ACTIVE,
      },
    });

    await tx.auditLog.create({
      data: {
        shopId: createdShop.id,
        userId: createdOwner.id,
        action: 'SHOP_REGISTERED',
        entity: 'Shop',
        entityId: createdShop.id,
        description: `Registered shop "${createdShop.shopName}" with owner "${createdOwner.email}".`,
      },
    });

    return { shop: createdShop, owner: createdOwner };
  });

  const token = signAccessToken({
    userId: owner.id,
    shopId: shop.id,
    role: owner.role,
  });

  return {
    token,
    user: toSafeUser(owner),
    shop: toSafeShop(shop),
  };
}

export async function loginUser(input: LoginInput): Promise<AuthResponseData> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: { shop: true },
  });

  if (!user) {
    throw new AppError(401, 'Invalid email or password.');
  }

  const isPasswordValid = await verifyPassword(input.password, user.password);
  if (!isPasswordValid) {
    throw new AppError(401, 'Invalid email or password.');
  }

  if (user.status !== UserStatus.ACTIVE) {
    throw new AppError(403, 'Your account is inactive. Please contact your shop administrator.');
  }

  if (user.shop.status !== ShopStatus.ACTIVE) {
    throw new AppError(403, 'Your shop account is currently inactive or suspended.');
  }

  const token = signAccessToken({
    userId: user.id,
    shopId: user.shopId,
    role: user.role,
  });

  return {
    token,
    user: toSafeUser(user),
    shop: toSafeShop(user.shop),
  };
}

export async function getCurrentUser(
  authUser: JwtUserPayload
): Promise<CurrentUserResponseData> {
  const user = await prisma.user.findFirst({
    where: {
      id: authUser.userId,
      shopId: authUser.shopId,
    },
    include: { shop: true },
  });

  if (!user) {
    throw new AppError(401, 'Authenticated user was not found.');
  }

  if (user.status !== UserStatus.ACTIVE) {
    throw new AppError(403, 'Your account is inactive.');
  }

  if (user.shop.status !== ShopStatus.ACTIVE) {
    throw new AppError(403, 'Your shop account is currently inactive or suspended.');
  }

  return {
    user: toSafeUser(user),
    shop: toSafeShop(user.shop),
  };
}
