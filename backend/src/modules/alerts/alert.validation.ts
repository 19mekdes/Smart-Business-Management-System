import { z } from 'zod';
import { AlertStatus, AlertType } from '../../generated/prisma/client';

const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Please provide a valid ISO date string.',
  });

export const listAlertsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    alertType: z.enum([AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK]).optional(),
    status: z
      .enum([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED, AlertStatus.RESOLVED])
      .optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    search: z.string().trim().max(100).optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z
      .enum(['createdAt', 'acknowledgedAt', 'resolvedAt', 'status', 'alertType'])
      .default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export const listStockConditionQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    sortBy: z.enum(['name', 'quantity', 'minimumStock']).default('name'),
    order: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export const acknowledgeAlertBodySchema = z.object({}).strict().optional();

export type ListAlertsQuery = z.infer<typeof listAlertsQuerySchema>;
export type ListStockConditionQuery = z.infer<typeof listStockConditionQuerySchema>;
