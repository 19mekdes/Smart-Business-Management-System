import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as saleService from './sale.service';
import { createSaleSchema, listSalesQuerySchema } from './sale.validation';

export async function createSale(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createSaleSchema.parse(req.body);
    const sale = await saleService.createSale(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Sale processed successfully.',
      data: sale,
    });
  } catch (error) {
    next(error);
  }
}

export async function listSales(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listSalesQuerySchema.parse(req.query);
    const result = await saleService.listSales(req.user, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Sales retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const sale = await saleService.getSaleById(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Sale retrieved successfully.',
      data: sale,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleItems(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const result = await saleService.getSaleItems(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Sale items retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleReceipt(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const receipt = await saleService.getSaleReceipt(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Sale receipt retrieved successfully.',
      data: receipt,
    });
  } catch (error) {
    next(error);
  }
}

export async function cancelSale(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const sale = await saleService.cancelSale(req.user.shopId, req.user.userId, id);

    res.status(200).json({
      success: true,
      message: 'Sale cancelled successfully.',
      data: sale,
    });
  } catch (error) {
    next(error);
  }
}
