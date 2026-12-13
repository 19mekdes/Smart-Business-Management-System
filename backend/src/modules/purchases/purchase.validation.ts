import { z } from 'zod';
import { PurchaseStatus } from '../../generated/prisma/client';

function preprocessNumber<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    schema
  );
}

const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Please provide a valid ISO date string.',
  });

const purchaseItemInputSchema = z
  .object({
    productId: z.string().uuid('Product ID must be a valid UUID.'),
    quantity: preprocessNumber(
      z
        .number({ message: 'Quantity must be a valid number.' })
        .int('Quantity must be a whole integer.')
        .min(1, 'Quantity must be at least 1.')
    ),
    unitCost: preprocessNumber(
      z
        .number({ message: 'Unit cost must be a valid number.' })
        .finite('Unit cost must be finite.')
        .gt(0, 'Unit cost must be greater than zero.')
    ),
  })
  .strict();

export const createPurchaseSchema = z
  .object({
    supplierId: z.string().uuid('Supplier ID must be a valid UUID.'),
    purchaseDate: dateStringSchema.optional(),
    referenceNumber: z
      .string()
      .trim()
      .min(1, 'Reference number is required.')
      .max(64, 'Reference number must not exceed 64 characters.'),
    items: z
      .array(purchaseItemInputSchema)
      .min(1, 'At least one purchase item is required.')
      .max(200, 'Cannot exceed 200 items in a single purchase.'),
  })
  .strict();

export const updatePurchaseSchema = z
  .object({
    supplierId: z.string().uuid('Supplier ID must be a valid UUID.').optional(),
    purchaseDate: dateStringSchema.optional(),
    referenceNumber: z
      .string()
      .trim()
      .min(1, 'Reference number cannot be empty.')
      .max(64, 'Reference number must not exceed 64 characters.')
      .optional(),
    items: z
      .array(purchaseItemInputSchema)
      .min(1, 'At least one purchase item is required.')
      .max(200, 'Cannot exceed 200 items in a single purchase.')
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided.',
  });

export const listPurchasesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(64).optional(),
    supplierId: z.string().uuid('Supplier ID must be a valid UUID.').optional(),
    status: z
      .enum([
        PurchaseStatus.DRAFT,
        PurchaseStatus.PENDING,
        PurchaseStatus.RECEIVED,
        PurchaseStatus.CANCELLED,
      ])
      .optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z.enum(['purchaseDate', 'createdAt']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type PurchaseItemInput = z.infer<typeof purchaseItemInputSchema>;
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
export type UpdatePurchaseInput = z.infer<typeof updatePurchaseSchema>;
export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;
