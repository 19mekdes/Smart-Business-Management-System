import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as returnService from './return.service';
import {
  createReturnSchema,
  listReturnsQuerySchema,
  saleIdParamSchema,
} from './return.validation';

export async function createReturn(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createReturnSchema.parse(req.body);
    const createdReturn = await returnService.createReturn(req.user, validatedInput);

    res.status(201).json({
      success: true,
      message: 'Return processed successfully.',
      data: createdReturn,
    });
  } catch (error) {
    next(error);
  }
}

export async function listReturns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listReturnsQuerySchema.parse(req.query);
    const result = await returnService.listReturns(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Returns retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getReturnById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const foundReturn = await returnService.getReturnById(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Return retrieved successfully.',
      data: foundReturn,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleReturns(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { saleId } = saleIdParamSchema.parse(req.params);
    const result = await returnService.getSaleReturns(req.user, saleId);

    res.status(200).json({
      success: true,
      message: 'Sale returns retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSaleReturnSummary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { saleId } = saleIdParamSchema.parse(req.params);
    const summary = await returnService.getSaleReturnSummary(req.user, saleId);

    res.status(200).json({
      success: true,
      message: 'Sale return summary retrieved successfully.',
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}
