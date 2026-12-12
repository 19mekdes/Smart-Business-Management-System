import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import * as shopService from './shop.service';
import { updateShopSchema } from './shop.validation';

export async function getMyShop(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const shop = await shopService.getMyShop(req.user.shopId);

    res.status(200).json({
      success: true,
      message: 'Shop profile retrieved successfully.',
      data: shop,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyShop(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = updateShopSchema.parse(req.body);
    const updatedShop = await shopService.updateMyShop(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Shop profile updated successfully.',
      data: updatedShop,
    });
  } catch (error) {
    next(error);
  }
}
