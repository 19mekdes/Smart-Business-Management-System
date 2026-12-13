import { z } from 'zod';
import { SaleStatus } from '../../generated/prisma/client';

function preprocessInt(label: string) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    z
      .number({ message: `${label} must be a valid number.` })
      .int(`${label} must be a whole integer.`)
      .min(1, `${label} must be at least 1.`)
  );
}

const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Please provide a valid ISO date string.',
  });

export const saleItemInputSchema = z
  .object({
    productId: z.string().uuid('Product ID must be a valid UUID.'),
    quantity: preprocessInt('Quantity'),
  })
  .strict();

export const createSaleSchema = z
  .object({
    items: z
      .array(saleItemInputSchema)
      .min(1, 'At least one sale item is required.')
      .max(200, 'Cannot exceed 200 items in a single sale.'),
    notes: z
      .string()
      .trim()
      .max(1000, 'Notes must not exceed 1000 characters.')
      .nullable()
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
  })
  .strict();

export const listSalesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(50).optional(),
    status: z
      .enum([
        SaleStatus.COMPLETED,
        SaleStatus.PARTIAL,
        SaleStatus.CANCELLED,
        SaleStatus.REFUNDED,
      ])
      .optional(),
    userId: z.string().uuid('User ID must be a valid UUID.').optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z.enum(['saleDate', 'createdAt']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type SaleItemInput = z.infer<typeof saleItemInputSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
