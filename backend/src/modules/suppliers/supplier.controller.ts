import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as supplierService from './supplier.service';
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
  updateSupplierStatusSchema,
} from './supplier.validation';

export async function createSupplier(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createSupplierSchema.parse(req.body);
    const supplier = await supplierService.createSupplier(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Supplier created successfully.',
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
}

export async function listSuppliers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listSuppliersQuerySchema.parse(req.query);
    const result = await supplierService.listSuppliers(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Suppliers retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getSupplierById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const supplier = await supplierService.getSupplierById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Supplier retrieved successfully.',
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSupplier(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const validatedInput = updateSupplierSchema.parse(req.body);
    const supplier = await supplierService.updateSupplier(
      req.user.shopId,
      req.user.userId,
      id,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Supplier updated successfully.',
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSupplier(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    await supplierService.deleteSupplier(req.user.shopId, req.user.userId, id);

    res.status(200).json({
      success: true,
      message: 'Supplier deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

export async function updateSupplierStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const { status } = updateSupplierStatusSchema.parse(req.body);
    const supplier = await supplierService.updateSupplierStatus(
      req.user.shopId,
      req.user.userId,
      id,
      status
    );

    res.status(200).json({
      success: true,
      message: `Supplier status updated to ${status}.`,
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
}
