import { z } from 'zod';
import {
  AlertStatus,
  AlertType,
  PaymentMethod,
  PaymentStatus,
  PurchaseStatus,
  ReturnDisposition,
  ReturnStatus,
  SalePaymentStatus,
  SaleStatus,
} from '../../generated/prisma/client';

const dateStringSchema = z
  .string()
  .trim()
  .min(1, 'Date cannot be empty.')
  .refine((value) => !Number.isNaN(Date.parse(value)), {
    message: 'Please provide a valid ISO date string.',
  });

function validateDateRange(
  data: { startDate?: string; endDate?: string },
  ctx: z.RefinementCtx
): void {
  if (data.startDate && data.endDate) {
    const startMs = Date.parse(data.startDate);
    const endMs = Date.parse(data.endDate);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && startMs > endMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'startDate cannot be after endDate.',
        path: ['startDate'],
      });
    }
  }
}

export const dashboardReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
  })
  .strict()
  .superRefine(validateDateRange);

export const salesReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    userId: z.string().uuid('User ID must be a valid UUID.').optional(),
    saleStatus: z
      .enum([
        SaleStatus.COMPLETED,
        SaleStatus.PARTIAL,
        SaleStatus.CANCELLED,
        SaleStatus.REFUNDED,
      ])
      .optional(),
    paymentStatus: z
      .enum([
        SalePaymentStatus.UNPAID,
        SalePaymentStatus.PARTIALLY_PAID,
        SalePaymentStatus.PAID,
      ])
      .optional(),
    groupBy: z.enum(['day', 'month', 'product', 'cashier']).default('day'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export const profitLossReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export const purchaseReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    supplierId: z.string().uuid('Supplier ID must be a valid UUID.').optional(),
    status: z
      .enum([
        PurchaseStatus.DRAFT,
        PurchaseStatus.PENDING,
        PurchaseStatus.RECEIVED,
        PurchaseStatus.CANCELLED,
      ])
      .optional(),
    groupBy: z.enum(['day', 'month', 'supplier']).default('day'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export const inventoryReportQuerySchema = z
  .object({
    categoryId: z.string().uuid('Category ID must be a valid UUID.').optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    stockStatus: z
      .enum(['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK'])
      .default('ALL'),
    sortBy: z
      .enum(['name', 'quantity', 'valuation', 'minimumStock'])
      .default('name'),
    order: z.enum(['asc', 'desc']).default('asc'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict();

export const paymentReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    paymentMethod: z
      .enum([
        PaymentMethod.CASH,
        PaymentMethod.BANK_TRANSFER,
        PaymentMethod.MOBILE_MONEY,
        PaymentMethod.OTHER,
      ])
      .optional(),
    paymentStatus: z
      .enum([
        PaymentStatus.COMPLETED,
        PaymentStatus.PENDING,
        PaymentStatus.FAILED,
        PaymentStatus.VOIDED,
        PaymentStatus.REFUNDED,
      ])
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export const returnsReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    disposition: z
      .enum([ReturnDisposition.RESTOCK, ReturnDisposition.DAMAGED])
      .optional(),
    status: z
      .enum([
        ReturnStatus.PENDING,
        ReturnStatus.APPROVED,
        ReturnStatus.COMPLETED,
        ReturnStatus.REJECTED,
      ])
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export const stockAlertReportQuerySchema = z
  .object({
    startDate: dateStringSchema.optional(),
    endDate: dateStringSchema.optional(),
    alertType: z.enum([AlertType.LOW_STOCK, AlertType.OUT_OF_STOCK]).optional(),
    status: z
      .enum([AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED, AlertStatus.RESOLVED])
      .optional(),
    productId: z.string().uuid('Product ID must be a valid UUID.').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
  })
  .strict()
  .superRefine(validateDateRange);

export type DashboardReportQuery = z.infer<typeof dashboardReportQuerySchema>;
export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
export type ProfitLossReportQuery = z.infer<typeof profitLossReportQuerySchema>;
export type PurchaseReportQuery = z.infer<typeof purchaseReportQuerySchema>;
export type InventoryReportQuery = z.infer<typeof inventoryReportQuerySchema>;
export type PaymentReportQuery = z.infer<typeof paymentReportQuerySchema>;
export type ReturnsReportQuery = z.infer<typeof returnsReportQuerySchema>;
export type StockAlertReportQuery = z.infer<typeof stockAlertReportQuerySchema>;
