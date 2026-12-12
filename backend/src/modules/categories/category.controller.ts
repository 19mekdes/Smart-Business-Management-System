import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as categoryService from './category.service';
import {
  createCategorySchema,
  listCategoriesQuerySchema,
  updateCategorySchema,
} from './category.validation';

export async function createCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createCategorySchema.parse(req.body);
    const category = await categoryService.createCategory(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Category created successfully.',
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listCategoriesQuerySchema.parse(req.query);
    const result = await categoryService.listCategories(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Categories retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCategoryById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const category = await categoryService.getCategoryById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Category retrieved successfully.',
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const validatedInput = updateCategorySchema.parse(req.body);
    const category = await categoryService.updateCategory(
      req.user.shopId,
      req.user.userId,
      id,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Category updated successfully.',
      data: category,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteCategory(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    await categoryService.deleteCategory(req.user.shopId, req.user.userId, id);

    res.status(200).json({
      success: true,
      message: 'Category deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}
