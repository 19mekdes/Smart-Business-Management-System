import { z } from 'zod';
import { InventoryMovementType } from '../../generated/prisma/client';

const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Please provide a valid ISO date string.',
  });

export const productIdParamSchema = z.object({
  productId: z.string().uuid('Product ID must be a valid UUID.'),
});

export const listInventoryQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    stockStatus: z.enum(['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK']).optional(),
    sortBy: z.enum(['name', 'quantity', 'updatedAt']).default('name'),
    order: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export const listStockAlertQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
  })
  .strict();

export const listBatchesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    status: z.enum(['AVAILABLE', 'EXHAUSTED', 'ALL']).optional(),
    includeExhausted: z.enum(['true', 'false']).optional(),
    order: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export const listMovementsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    movementType: z
      .enum([
        InventoryMovementType.PURCHASE_RECEIVED,
        InventoryMovementType.SALE,
        InventoryMovementType.RETURN,
        InventoryMovementType.ADJUSTMENT,
      ])
      .optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type ListInventoryQuery = z.infer<typeof listInventoryQuerySchema>;
export type ListStockAlertQuery = z.infer<typeof listStockAlertQuerySchema>;
export type ListBatchesQuery = z.infer<typeof listBatchesQuerySchema>;
export type ListMovementsQuery = z.infer<typeof listMovementsQuerySchema>;
