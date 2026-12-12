import { prisma } from '../../config/database';
import { AppError } from '../../middlewares/error.middleware';
import type { SafeShopInfo } from '../auth/auth.types';
import type { UpdateShopInput } from './shop.validation';

const SAFE_SHOP_SELECT = {
  id: true,
  shopName: true,
  email: true,
  phone: true,
  address: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function getMyShop(shopId: string): Promise<SafeShopInfo> {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: SAFE_SHOP_SELECT,
  });

  if (!shop) {
    throw new AppError(404, 'Shop not found.');
  }

  return shop;
}

export async function updateMyShop(
  shopId: string,
  actorUserId: string,
  input: UpdateShopInput
): Promise<SafeShopInfo> {
  const existingShop = await prisma.shop.findUnique({
    where: { id: shopId },
    select: { id: true, email: true },
  });

  if (!existingShop) {
    throw new AppError(404, 'Shop not found.');
  }

  if (input.email !== existingShop.email) {
    const emailTaken = await prisma.shop.findFirst({
      where: {
        email: input.email,
        NOT: { id: shopId },
      },
      select: { id: true },
    });

    if (emailTaken) {
      throw new AppError(409, 'A shop with this email already exists.');
    }
  }

  return prisma.$transaction(async (tx) => {
    const updatedShop = await tx.shop.update({
      where: { id: shopId },
      data: {
        shopName: input.shopName,
        email: input.email,
        phone: input.phone,
        ...(input.address !== undefined ? { address: input.address || null } : {}),
      },
      select: SAFE_SHOP_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SHOP_UPDATED',
        entity: 'Shop',
        entityId: shopId,
        description: `Updated shop profile for "${updatedShop.shopName}".`,
      },
    });

    return updatedShop;
  });
}
