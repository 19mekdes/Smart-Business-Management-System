import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import * as inventoryService from './inventory.service';
import {
  listBatchesQuerySchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  listStockAlertQuerySchema,
  productIdParamSchema,
} from './inventory.validation';

export async function listInventory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listInventoryQuerySchema.parse(req.query);
    const result = await inventoryService.listInventory(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Inventory retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductInventory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { productId } = productIdParamSchema.parse(req.params);
    const result = await inventoryService.getProductInventory(req.user.shopId, productId);

    res.status(200).json({
      success: true,
      message: 'Product inventory retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductBatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { productId } = productIdParamSchema.parse(req.params);
    const validatedQuery = listBatchesQuerySchema.parse(req.query);
    const result = await inventoryService.getProductBatches(
      req.user.shopId,
      productId,
      validatedQuery
    );

    res.status(200).json({
      success: true,
      message: 'Inventory batches retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getLowStockProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listStockAlertQuerySchema.parse(req.query);
    const result = await inventoryService.getLowStockProducts(
      req.user.shopId,
      validatedQuery
    );

    res.status(200).json({
      success: true,
      message: 'Low-stock products retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getOutOfStockProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listStockAlertQuerySchema.parse(req.query);
    const result = await inventoryService.getOutOfStockProducts(
      req.user.shopId,
      validatedQuery
    );

    res.status(200).json({
      success: true,
      message: 'Out-of-stock products retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listInventoryMovements(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listMovementsQuerySchema.parse(req.query);
    const result = await inventoryService.listInventoryMovements(
      req.user.shopId,
      validatedQuery
    );

    res.status(200).json({
      success: true,
      message: 'Inventory movements retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
