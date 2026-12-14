import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as alertService from './alert.service';
import {
  acknowledgeAlertBodySchema,
  listAlertsQuerySchema,
  listStockConditionQuerySchema,
} from './alert.validation';

export async function listAlerts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listAlertsQuerySchema.parse(req.query);
    const result = await alertService.listAlerts(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Stock alerts retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getAlertSummary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const summary = await alertService.getAlertSummary(req.user.shopId);

    res.status(200).json({
      success: true,
      message: 'Stock alert summary retrieved successfully.',
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

export async function listLowStockProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listStockConditionQuerySchema.parse(req.query);
    const result = await alertService.listLowStockProducts(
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

export async function listOutOfStockProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listStockConditionQuerySchema.parse(req.query);
    const result = await alertService.listOutOfStockProducts(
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

export async function getAlertById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const alert = await alertService.getAlertById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Stock alert retrieved successfully.',
      data: alert,
    });
  } catch (error) {
    next(error);
  }
}

export async function acknowledgeAlert(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    acknowledgeAlertBodySchema.parse(req.body ?? {});

    const updatedAlert = await alertService.acknowledgeAlert(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Stock alert acknowledged successfully.',
      data: updatedAlert,
    });
  } catch (error) {
    next(error);
  }
}
