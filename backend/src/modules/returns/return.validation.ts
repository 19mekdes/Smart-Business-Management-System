import { z } from 'zod';
import {
  PaymentMethod,
  ReturnDisposition,
  ReturnStatus,
} from '../../generated/prisma/client';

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

const optionalText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} must not exceed ${maxLen} characters.`)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

export const saleIdParamSchema = z.object({
  saleId: z.string().uuid('Sale ID must be a valid UUID.'),
});

export const returnItemInputSchema = z
  .object({
    saleItemId: z.string().uuid('Sale item ID must be a valid UUID.'),
    quantity: preprocessInt('Quantity'),
    disposition: z.enum([ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED], {
      message: 'Disposition must be RESTOCK or DAMAGED.',
    }),
    notes: optionalText(1000, 'Notes'),
  })
  .strict();

export const createReturnSchema = z
  .object({
    saleId: z.string().uuid('Sale ID must be a valid UUID.'),
    reason: z
      .string({ message: 'Return reason is required.' })
      .trim()
      .min(1, 'Return reason cannot be empty.')
      .max(1000, 'Return reason must not exceed 1000 characters.'),
    items: z
      .array(returnItemInputSchema)
      .min(1, 'At least one return item is required.')
      .max(200, 'Cannot exceed 200 items in a single return.'),
    returnDate: dateStringSchema.optional(),
    refundMethod: z
      .enum([
        PaymentMethod.CASH,
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.MOBILE_MONEY,
        PaymentMethod.OTHER,
      ])
      .optional(),
    refundReference: optionalText(100, 'Refund reference'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      if (seen.has(item.saleItemId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Duplicate saleItemId values are not allowed in a single return request.',
          path: ['items', index, 'saleItemId'],
        });
      }
      seen.add(item.saleItemId);
    });
  });

export const listReturnsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    saleId: z.string().uuid('Sale ID must be a valid UUID.').optional(),
    status: z
      .enum([
        ReturnStatus.PENDING,
        ReturnStatus.APPROVED,
        ReturnStatus.COMPLETED,
        ReturnStatus.REJECTED,
      ])
      .optional(),
    disposition: z
      .enum([ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED])
      .optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z.enum(['returnDate', 'createdAt', 'totalRefund']).default('returnDate'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type ReturnItemInput = z.infer<typeof returnItemInputSchema>;
export type CreateReturnInput = z.infer<typeof createReturnSchema>;
export type ListReturnsQuery = z.infer<typeof listReturnsQuerySchema>;
