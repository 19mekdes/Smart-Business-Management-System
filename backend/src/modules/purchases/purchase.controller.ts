import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as purchaseService from './purchase.service';
import {
  createPurchaseSchema,
  listPurchasesQuerySchema,
  updatePurchaseSchema,
} from './purchase.validation';

export async function createPurchase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createPurchaseSchema.parse(req.body);
    const purchase = await purchaseService.createPurchase(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Purchase draft created successfully.',
      data: purchase,
    });
  } catch (error) {
    next(error);
  }
}

export async function listPurchases(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listPurchasesQuerySchema.parse(req.query);
    const result = await purchaseService.listPurchases(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Purchases retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const purchase = await purchaseService.getPurchaseById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Purchase retrieved successfully.',
      data: purchase,
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePurchase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const validatedInput = updatePurchaseSchema.parse(req.body);
    const purchase = await purchaseService.updatePurchase(
      req.user.shopId,
      req.user.userId,
      id,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Purchase updated successfully.',
      data: purchase,
    });
  } catch (error) {
    next(error);
  }
}

export async function receivePurchase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const purchase = await purchaseService.receivePurchase(
      req.user.shopId,
      req.user.userId,
      id
    );

    res.status(200).json({
      success: true,
      message: 'Purchase received and inventory batches created successfully.',
      data: purchase,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelPurchase(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const purchase = await purchaseService.cancelPurchase(
      req.user.shopId,
      req.user.userId,
      id
    );

    res.status(200).json({
      success: true,
      message: 'Purchase cancelled successfully.',
      data: purchase,
    });
  } catch (error) {
    next(error);
  }
}
