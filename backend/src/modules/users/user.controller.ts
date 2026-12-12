import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/error.middleware';
import { uuidParamSchema } from '../../utils/validation';
import * as userService from './user.service';
import {
  createEmployeeSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
} from './user.validation';

export async function createEmployee(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedInput = createEmployeeSchema.parse(req.body);
    const employee = await userService.createEmployee(
      req.user.shopId,
      req.user.userId,
      validatedInput
    );

    res.status(201).json({
      success: true,
      message: 'Employee created successfully.',
      data: employee,
    });
  } catch (error) {
    next(error);
  }
}

export async function listEmployees(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const validatedQuery = listEmployeesQuerySchema.parse(req.query);
    const result = await userService.listEmployees(req.user.shopId, validatedQuery);

    res.status(200).json({
      success: true,
      message: 'Employees retrieved successfully.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getEmployeeById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const employee = await userService.getEmployeeById(req.user.shopId, id);

    res.status(200).json({
      success: true,
      message: 'Employee retrieved successfully.',
      data: employee,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEmployee(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const validatedInput = updateEmployeeSchema.parse(req.body);
    const updatedEmployee = await userService.updateEmployee(
      req.user.shopId,
      req.user.userId,
      id,
      validatedInput
    );

    res.status(200).json({
      success: true,
      message: 'Employee updated successfully.',
      data: updatedEmployee,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateEmployeeStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'Authentication required.');
    }

    const { id } = uuidParamSchema.parse(req.params);
    const { status } = updateEmployeeStatusSchema.parse(req.body);
    const updatedEmployee = await userService.updateEmployeeStatus(
      req.user.shopId,
      req.user.userId,
      id,
      status
    );

    res.status(200).json({
      success: true,
      message: `Employee status updated to ${status}.`,
      data: updatedEmployee,
    });
  } catch (error) {
    next(error);
  }
}
