import { prisma } from '../../config/database';
import {
  PaymentMethod,
  PaymentStatus,
  Prisma,
  SalePaymentStatus,
  SaleStatus,
  UserRole,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type { JwtUserPayload } from '../auth/auth.types';
import type { ListPaymentsQuery, RecordPaymentInput } from './payment.validation';

export interface PaymentDto {
  id: string;
  shopId: string;
  saleId: string;
  userId: string | null;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: Date;
  referenceNumber: string | null;
  notes: string | null;
  status: PaymentStatus;
  createdAt: Date;
  updatedAt: Date;
  sale: {
    id: string;
    saleNumber: string;
    totalAmount: number;
    status: SaleStatus;
    paymentStatus: SalePaymentStatus;
  };
  recordedBy: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  } | null;
}

export interface SalePaymentSummaryDto {
  saleId: string;
  saleNumber: string;
  saleStatus: SaleStatus;
  totalAmount: number;
  paidAmount: number;
  outstandingAmount: number;
  paymentStatus: SalePaymentStatus;
  completedPaymentsCount: number;
}

interface LockedSaleRow {
  id: string;
  userId: string;
  saleNumber: string;
  totalAmount: Prisma.Decimal;
  status: SaleStatus;
}

const PAYMENT_SELECT = {
  id: true,
  shopId: true,
  saleId: true,
  userId: true,
  amount: true,
  paymentMethod: true,
  paymentDate: true,
  referenceNumber: true,
  notes: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  sale: {
    select: {
      id: true,
      saleNumber: true,
      totalAmount: true,
      status: true,
      paymentStatus: true,
    },
  },
  user: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
} as const;

type SelectedPayment = Prisma.PaymentGetPayload<{ select: typeof PAYMENT_SELECT }>;

function toNumber2(value: Prisma.Decimal): number {
  return Number(value.toFixed(2));
}

function toPaymentDto(row: SelectedPayment): PaymentDto {
  return {
    id: row.id,
    shopId: row.shopId,
    saleId: row.saleId,
    userId: row.userId,
    amount: toNumber2(row.amount),
    paymentMethod: row.paymentMethod,
    paymentDate: row.paymentDate,
    referenceNumber: row.referenceNumber,
    notes: row.notes,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sale: {
      id: row.sale.id,
      saleNumber: row.sale.saleNumber,
      totalAmount: toNumber2(row.sale.totalAmount),
      status: row.sale.status,
      paymentStatus: row.sale.paymentStatus,
    },
    recordedBy: row.user,
  };
}

function computeSalePaymentStatus(
  paidAmount: Prisma.Decimal,
  totalAmount: Prisma.Decimal
): SalePaymentStatus {
  if (paidAmount.lte(0)) {
    return SalePaymentStatus.UNPAID;
  }
  if (paidAmount.gte(totalAmount)) {
    return SalePaymentStatus.PAID;
  }
  return SalePaymentStatus.PARTIALLY_PAID;
}

function parseEndDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

function assertSaleOwnershipForCashier(
  authUser: JwtUserPayload,
  saleUserId: string,
  actionMessage: string
): void {
  if (authUser.role === UserRole.CASHIER && saleUserId !== authUser.userId) {
    throw new AppError(403, actionMessage);
  }
}

export async function recordPayment(
  authUser: JwtUserPayload,
  input: RecordPaymentInput
): Promise<{ payment: PaymentDto; summary: SalePaymentSummaryDto }> {
  const paymentAmount = new Prisma.Decimal(input.amount).toDecimalPlaces(2);
  const paymentDate = input.paymentDate ? new Date(input.paymentDate) : new Date();

  return prisma.$transaction(async (tx) => {
    // Lock Sale row in PostgreSQL so concurrent payment requests serialize safely
    const lockedSales = await tx.$queryRaw<LockedSaleRow[]>(Prisma.sql`
      SELECT id, "userId", "saleNumber", "totalAmount", status
      FROM sales
      WHERE id = ${input.saleId}::uuid
        AND "shopId" = ${authUser.shopId}::uuid
      FOR UPDATE
    `);

    const sale = lockedSales[0];
    if (!sale) {
      throw new AppError(404, 'Sale not found.');
    }

    assertSaleOwnershipForCashier(
      authUser,
      sale.userId,
      'Cashiers can only record payments for their own sales.'
    );

    if (sale.status === SaleStatus.CANCELLED || sale.status === SaleStatus.REFUNDED) {
      throw new AppError(409, 'Cannot record payment for a cancelled or refunded sale.');
    }

    const completedAgg = await tx.payment.aggregate({
      where: {
        saleId: input.saleId,
        shopId: authUser.shopId,
        status: PaymentStatus.COMPLETED,
      },
      _sum: {
        amount: true,
      },
      _count: {
        id: true,
      },
    });

    const totalAmount = new Prisma.Decimal(sale.totalAmount);
    const paidSoFar = new Prisma.Decimal(completedAgg._sum.amount ?? 0);
    const remainingBalance = totalAmount.sub(paidSoFar);

    if (remainingBalance.lte(0)) {
      throw new AppError(409, 'This sale is already fully paid.');
    }

    if (paymentAmount.gt(remainingBalance)) {
      throw new AppError(
        409,
        `Payment amount (${paymentAmount.toFixed(2)}) exceeds the outstanding balance (${remainingBalance.toFixed(2)}).`
      );
    }

    const newPaidAmount = paidSoFar.add(paymentAmount);
    const newOutstanding = totalAmount.sub(newPaidAmount);
    const nextPaymentStatus = computeSalePaymentStatus(newPaidAmount, totalAmount);

    const createdPayment = await tx.payment.create({
      data: {
        shopId: authUser.shopId,
        saleId: input.saleId,
        userId: authUser.userId,
        amount: paymentAmount.toFixed(2),
        paymentMethod: input.paymentMethod,
        paymentDate,
        referenceNumber: input.referenceNumber ?? null,
        notes: input.notes ?? null,
        status: PaymentStatus.COMPLETED,
      },
      select: { id: true },
    });

    await tx.sale.update({
      where: {
        id_shopId: {
          id: input.saleId,
          shopId: authUser.shopId,
        },
      },
      data: {
        paymentStatus: nextPaymentStatus,
      },
    });

    await tx.auditLog.create({
      data: {
        shopId: authUser.shopId,
        userId: authUser.userId,
        action: 'PAYMENT_CREATED',
        entity: 'Payment',
        entityId: createdPayment.id,
        description: `Recorded ${input.paymentMethod} payment of ${paymentAmount.toFixed(2)} for sale ${sale.saleNumber} (sale payment status: ${nextPaymentStatus}).`,
      },
    });

    const fullPayment = await tx.payment.findFirstOrThrow({
      where: {
        id: createdPayment.id,
        shopId: authUser.shopId,
      },
      select: PAYMENT_SELECT,
    });

    return {
      payment: toPaymentDto(fullPayment),
      summary: {
        saleId: sale.id,
        saleNumber: sale.saleNumber,
        saleStatus: sale.status,
        totalAmount: toNumber2(totalAmount),
        paidAmount: toNumber2(newPaidAmount),
        outstandingAmount: toNumber2(newOutstanding),
        paymentStatus: nextPaymentStatus,
        completedPaymentsCount: completedAgg._count.id + 1,
      },
    };
  });
}

export async function listPayments(
  shopId: string,
  query: ListPaymentsQuery
): Promise<{
  payments: PaymentDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const where: Prisma.PaymentWhereInput = {
    shopId,
  };

  if (query.saleId) {
    where.saleId = query.saleId;
  }

  if (query.paymentMethod) {
    where.paymentMethod = query.paymentMethod;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.OR = [
      { referenceNumber: { contains: query.search, mode: 'insensitive' } },
      { sale: { saleNumber: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  if (query.startDate || query.endDate) {
    where.paymentDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const total = await prisma.payment.count({ where });
  const rows = await prisma.payment.findMany({
    where,
    select: PAYMENT_SELECT,
    orderBy: [{ [query.sortBy]: query.order }, { id: query.order }],
    skip,
    take: query.limit,
  });

  return {
    payments: rows.map(toPaymentDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPaymentById(
  authUser: JwtUserPayload,
  paymentId: string
): Promise<PaymentDto> {
  const payment = await prisma.payment.findFirst({
    where: {
      id: paymentId,
      shopId: authUser.shopId,
    },
    select: PAYMENT_SELECT,
  });

  if (!payment) {
    throw new AppError(404, 'Payment not found.');
  }

  if (authUser.role === UserRole.CASHIER && payment.userId !== authUser.userId) {
    throw new AppError(403, 'Cashiers can only view their own payment records.');
  }

  return toPaymentDto(payment);
}

async function computeSaleSummaryInternal(
  shopId: string,
  saleId: string,
  authUser: JwtUserPayload
): Promise<SalePaymentSummaryDto> {
  const sale = await prisma.sale.findFirst({
    where: {
      id: saleId,
      shopId,
    },
    select: {
      id: true,
      userId: true,
      saleNumber: true,
      totalAmount: true,
      status: true,
    },
  });

  if (!sale) {
    throw new AppError(404, 'Sale not found.');
  }

  assertSaleOwnershipForCashier(
    authUser,
    sale.userId,
    'Cashiers can only view payment details for their own sales.'
  );

  const completedAgg = await prisma.payment.aggregate({
    where: {
      saleId,
      shopId,
      status: PaymentStatus.COMPLETED,
    },
    _sum: {
      amount: true,
    },
    _count: {
      id: true,
    },
  });

  const totalAmount = new Prisma.Decimal(sale.totalAmount);
  const paidAmount = new Prisma.Decimal(completedAgg._sum.amount ?? 0);
  const outstanding = totalAmount.sub(paidAmount);
  const safeOutstanding = outstanding.isNegative()
    ? new Prisma.Decimal(0)
    : outstanding;

  return {
    saleId: sale.id,
    saleNumber: sale.saleNumber,
    saleStatus: sale.status,
    totalAmount: toNumber2(totalAmount),
    paidAmount: toNumber2(paidAmount),
    outstandingAmount: toNumber2(safeOutstanding),
    paymentStatus: computeSalePaymentStatus(paidAmount, totalAmount),
    completedPaymentsCount: completedAgg._count.id,
  };
}

export async function getSalePayments(
  authUser: JwtUserPayload,
  saleId: string
): Promise<{ summary: SalePaymentSummaryDto; payments: PaymentDto[] }> {
  const summary = await computeSaleSummaryInternal(authUser.shopId, saleId, authUser);

  const rows = await prisma.payment.findMany({
    where: {
      saleId,
      shopId: authUser.shopId,
    },
    select: PAYMENT_SELECT,
    orderBy: [{ paymentDate: 'asc' }, { createdAt: 'asc' }],
  });

  return {
    summary,
    payments: rows.map(toPaymentDto),
  };
}

export async function getSalePaymentSummary(
  authUser: JwtUserPayload,
  saleId: string
): Promise<SalePaymentSummaryDto> {
  return computeSaleSummaryInternal(authUser.shopId, saleId, authUser);
}
