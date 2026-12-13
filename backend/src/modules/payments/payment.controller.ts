import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as paymentService from './payment.service';
import {
  listPaymentsQuerySchema,
  recordPaymentSchema,
  saleIdParamSchema,
} from './payment.validation';

export async function recordPayment(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = recordPaymentSchema.parse(req.body);
    const result = await paymentService.recordPayment(req.user, validatedInput);

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function listPayments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listPaymentsQuerySchema.parse(req.query);
    const result = await paymentService.listPayments(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Payments retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPaymentById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const payment = await paymentService.getPaymentById(req.user, id);

    res.status(200).json({
      success: true,
      message: 'Payment retrieved successfully.',
      data: payment,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSalePayments(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { saleId } = saleIdParamSchema.parse(req.params);
    const result = await paymentService.getSalePayments(req.user, saleId);

    res.status(200).json({
      success: true,
      message: 'Sale payments retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSalePaymentSummary(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { saleId } = saleIdParamSchema.parse(req.params);
    const summary = await paymentService.getSalePaymentSummary(req.user, saleId);

    res.status(200).json({
      success: true,
      message: 'Sale payment summary retrieved successfully.',
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}
