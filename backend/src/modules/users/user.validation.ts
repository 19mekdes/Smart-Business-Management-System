import { z } from 'zod';
import { UserRole, UserStatus } from '../../generated/prisma/client';
import { emailSchema, strongPasswordSchema } from '../../utils/validation';

const employeeRoleSchema = z.enum([UserRole.MANAGER, UserRole.CASHIER], {
  message: 'Role must be either MANAGER or CASHIER.',
});

export const createEmployeeSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(150, 'Full name must not exceed 150 characters.'),
    email: emailSchema,
    password: strongPasswordSchema,
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters.')
      .max(30, 'Phone number must not exceed 30 characters.')
      .optional(),
    role: employeeRoleSchema,
  })
  .strict();

export const listEmployeesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    role: z.enum([UserRole.OWNER, UserRole.MANAGER, UserRole.CASHIER]).optional(),
    status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE]).optional(),
  })
  .strict();

export const updateEmployeeSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(150, 'Full name must not exceed 150 characters.')
      .optional(),
    email: emailSchema.optional(),
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters.')
      .max(30, 'Phone number must not exceed 30 characters.')
      .nullable()
      .optional(),
    role: employeeRoleSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided.',
  });

export const updateEmployeeStatusSchema = z
  .object({
    status: z.enum([UserStatus.ACTIVE, UserStatus.INACTIVE], {
      message: 'Status must be either ACTIVE or INACTIVE.',
    }),
  })
  .strict();

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type ListEmployeesQuery = z.infer<typeof listEmployeesQuerySchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type UpdateEmployeeStatusInput = z.infer<typeof updateEmployeeStatusSchema>;
