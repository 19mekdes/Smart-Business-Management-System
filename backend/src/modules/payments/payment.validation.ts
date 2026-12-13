import { z } from 'zod';
import {
  PaymentMethod,
  PaymentStatus,
  Prisma,
} from '../../generated/prisma/client';

function preprocessAmount() {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() !== '' ? Number(value) : value),
    z
      .number({ message: 'Payment amount must be a valid number.' })
      .finite('Payment amount must be finite.')
      .gt(0, 'Payment amount must be greater than zero.')
      .refine((val) => new Prisma.Decimal(val).decimalPlaces() <= 2, {
        message: 'Payment amount cannot have more than 2 decimal places.',
      })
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

export const recordPaymentSchema = z
  .object({
    saleId: z.string().uuid('Sale ID must be a valid UUID.'),
    amount: preprocessAmount(),
    paymentMethod: z.enum(
      [
        PaymentMethod.CASH,
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.MOBILE_MONEY,
        PaymentMethod.OTHER,
      ],
      {
        message:
          'Payment method must be CASH, BANK_TRANSFER, MOBILE_MONEY, or OTHER.',
      }
    ),
    referenceNumber: optionalText(100, 'Reference number'),
    notes: optionalText(1000, 'Notes'),
    paymentDate: dateStringSchema.optional(),
  })
  .strict();

export const listPaymentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    saleId: z.string().uuid('Sale ID must be a valid UUID.').optional(),
    paymentMethod: z
      .enum([
        PaymentMethod.CASH,
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.MOBILE_MONEY,
        PaymentMethod.OTHER,
      ])
      .optional(),
    status: z
      .enum([
        PaymentStatus.COMPLETED,
        PaymentStatus.PENDING,
        PaymentStatus.FAILED,
        PaymentStatus.VOIDED,
        PaymentStatus.REFUNDED,
      ])
      .optional(),
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    sortBy: z.enum(['paymentDate', 'createdAt', 'amount']).default('paymentDate'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;
