import { z } from 'zod';
import { ProductStatus } from '../../generated/prisma/client';

function preprocessNumber<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    schema
  );
}

const optionalText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} must not exceed ${maxLen} characters.`)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

const purchasePriceSchema = preprocessNumber(
  z
    .number({ message: 'Purchase price must be a valid number.' })
    .finite('Purchase price must be finite.')
    .min(0, 'Purchase price cannot be negative.')
);

const sellingPriceSchema = preprocessNumber(
  z
    .number({ message: 'Selling price must be a valid number.' })
    .finite('Selling price must be finite.')
    .gt(0, 'Selling price must be greater than zero.')
);

const minimumStockSchema = preprocessNumber(
  z
    .number({ message: 'Minimum stock must be a valid number.' })
    .int('Minimum stock must be an integer.')
    .min(0, 'Minimum stock cannot be negative.')
);

export const createProductSchema = z
  .object({
    categoryId: z.string().uuid('Category ID must be a valid UUID.'),
    name: z
      .string()
      .trim()
      .min(1, 'Product name is required.')
      .max(150, 'Product name must not exceed 150 characters.'),
    sku: z
      .string()
      .trim()
      .min(1, 'SKU is required.')
      .max(64, 'SKU must not exceed 64 characters.'),
    barcode: optionalText(64, 'Barcode'),
    description: optionalText(2000, 'Description'),
    unit: z
      .string()
      .trim()
      .min(1, 'Unit is required.')
      .max(30, 'Unit must not exceed 30 characters.')
      .default('pcs'),
    purchasePrice: purchasePriceSchema.default(0),
    sellingPrice: sellingPriceSchema,
    minimumStock: minimumStockSchema.default(0),
    status: z
      .enum([ProductStatus.ACTIVE, ProductStatus.INACTIVE], {
        message: 'Status must be ACTIVE or INACTIVE.',
      })
      .default(ProductStatus.ACTIVE),
  })
  .strict();

export const updateProductSchema = z
  .object({
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Product name cannot be empty.')
      .max(150, 'Product name must not exceed 150 characters.')
      .optional(),
    sku: z
      .string()
      .trim()
      .min(1, 'SKU cannot be empty.')
      .max(64, 'SKU must not exceed 64 characters.')
      .optional(),
    barcode: optionalText(64, 'Barcode'),
    description: optionalText(2000, 'Description'),
    unit: z
      .string()
      .trim()
      .min(1, 'Unit cannot be empty.')
      .max(30, 'Unit must not exceed 30 characters.')
      .optional(),
    purchasePrice: purchasePriceSchema.optional(),
    sellingPrice: sellingPriceSchema.optional(),
    minimumStock: minimumStockSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided.',
  });

export const updateProductStatusSchema = z
  .object({
    status: z.enum([ProductStatus.ACTIVE, ProductStatus.INACTIVE], {
      message: 'Status must be either ACTIVE or INACTIVE.',
    }),
  })
  .strict();

export const listProductsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    status: z
      .enum([ProductStatus.ACTIVE, ProductStatus.INACTIVE, ProductStatus.DISCONTINUED])
      .optional(),
    sortBy: z.enum(['name', 'createdAt', 'sellingPrice']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type UpdateProductStatusInput = z.infer<typeof updateProductStatusSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
