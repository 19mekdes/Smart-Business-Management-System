import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import * as reportService from './report.service';
import {
  dashboardReportQuerySchema,
  inventoryReportQuerySchema,
  paymentReportQuerySchema,
  profitLossReportQuerySchema,
  purchaseReportQuerySchema,
  returnsReportQuerySchema,
  salesReportQuerySchema,
  stockAlertReportQuerySchema,
} from './report.validation';

export async function getDashboardReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = dashboardReportQuerySchema.parse(req.query);
    const data = await reportService.getDashboardReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Dashboard report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSalesReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = salesReportQuerySchema.parse(req.query);
    const data = await reportService.getSalesReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Sales report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProfitLossReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = profitLossReportQuerySchema.parse(req.query);
    const data = await reportService.getProfitLossReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Profit and loss report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = purchaseReportQuerySchema.parse(req.query);
    const data = await reportService.getPurchaseReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Purchase report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getInventoryReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = inventoryReportQuerySchema.parse(req.query);
    const data = await reportService.getInventoryReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Inventory report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPaymentReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = paymentReportQuerySchema.parse(req.query);
    const data = await reportService.getPaymentReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Payment report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getReturnsReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = returnsReportQuerySchema.parse(req.query);
    const data = await reportService.getReturnsReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Returns report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function getStockAlertReport(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new AppError(401, 'Authentication required.');
    const query = stockAlertReportQuerySchema.parse(req.query);
    const data = await reportService.getStockAlertReport(req.user.shopId, query);
    res.status(200).json({
      success: true,
      message: 'Stock alert report retrieved successfully.',
      data,
    });
  } catch (error) {
    next(error);
  }
}
