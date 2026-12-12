import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as productService from './product.service';
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
  updateProductStatusSchema,
} from './product.validation';

export async function createProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createProductSchema.parse(req.body);
    const product = await productService.createProduct(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Product created successfully.',
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function listProducts(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listProductsQuerySchema.parse(req.query);
    const result = await productService.listProducts(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Products retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getProductById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const product = await productService.getProductById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Product retrieved successfully.',
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const validatedInput = updateProductSchema.parse(req.body);
    const product = await productService.updateProduct(
      req.user.shopId,
      req.user.userId,
      id,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Product updated successfully.',
      data: product,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteProduct(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    await productService.deleteProduct(req.user.shopId, req.user.userId, id);

    res.status(200).json({
      success: true,
      message: 'Product deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

export async function updateProductStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const { status } = updateProductStatusSchema.parse(req.body);
    const product = await productService.updateProductStatus(
      req.user.shopId,
      req.user.userId,
      id,
      status
    );

    res.status(200).json({
      success: true,
      message: `Product status updated to ${status}.`,
      data: product,
    });
  } catch (error) {
    next(error);
  }
}
