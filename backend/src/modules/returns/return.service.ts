import crypto from 'node:crypto';
import { prisma } from '../../config/database';
import {
  InventoryMovementType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ReturnDisposition,
  ReturnStatus,
  SalePaymentStatus,
  SaleStatus,
  UserRole,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { syncStockAlertsForProducts } from '../alerts/alert.service';
import type { JwtUserPayload } from '../auth/auth.types';
import type { CreateReturnInput, ListReturnsQuery } from './return.validation';

export interface ReturnBatchAllocationDto {
  id: string;
  batchConsumptionId: string;
  inventoryBatchId: string;
  quantity: number;
  unitCost: number;
  disposition: ReturnDisposition;
}

export interface ReturnItemDto {
  id: string;
  saleItemId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
  fifoCost: number;
  disposition: ReturnDisposition;
  restock: boolean;
  notes: string | null;
  batchAllocations: ReturnBatchAllocationDto[];
}

export interface ReturnRefundPaymentDto {
  id: string;
  amount: number;
  paymentMethod: PaymentMethod;
  paymentDate: Date;
  referenceNumber: string | null;
  status: PaymentStatus;
}

export interface ReturnDetailDto {
  id: string;
  shopId: string;
  saleId: string;
  userId: string;
  returnNumber: string | null;
  returnDate: Date;
  reason: string;
  totalReturnAmount: number;
  totalRefund: number;
  totalFifoCost: number;
  status: ReturnStatus;
  createdAt: Date;
  updatedAt: Date;
  sale: {
    id: string;
    saleNumber: string;
    saleDate: Date;
    totalAmount: number;
    status: SaleStatus;
    paymentStatus: SalePaymentStatus;
    userId: string;
  };
  processedBy: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
  items: ReturnItemDto[];
  payments: ReturnRefundPaymentDto[];
}

export interface ReturnListItemDto {
  id: string;
  shopId: string;
  saleId: string;
  userId: string;
  returnNumber: string | null;
  returnDate: Date;
  reason: string;
  totalReturnAmount: number;
  totalRefund: number;
  totalFifoCost: number;
  status: ReturnStatus;
  createdAt: Date;
  updatedAt: Date;
  sale: {
    id: string;
    saleNumber: string;
    totalAmount: number;
    status: SaleStatus;
  };
  processedBy: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
  _count: {
    items: number;
  };
}

export interface SaleReturnSummaryItemDto {
  saleItemId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  soldQuantity: number;
  returnedQuantity: number;
  restockedQuantity: number;
  damagedQuantity: number;
  remainingQuantity: number;
  unitPrice: number;
  returnableAmount: number;
}

export interface SaleReturnSummaryDto {
  saleId: string;
  saleNumber: string;
  saleStatus: SaleStatus;
  paymentStatus: SalePaymentStatus;
  saleTotalAmount: number;
  completedPaidAmount: number;
  alreadyRefundedAmount: number;
  refundablePaidBalance: number;
  totalSoldQuantity: number;
  totalReturnedQuantity: number;
  remainingReturnableQuantity: number;
  isFullyReturned: boolean;
  canReturn: boolean;
  returnsCount: number;
  items: SaleReturnSummaryItemDto[];
}

interface LockedSaleRow {
  id: string;
  userId: string;
  saleNumber: string;
  totalAmount: Prisma.Decimal;
  status: SaleStatus;
  paymentStatus: SalePaymentStatus;
}

interface LockedSaleItemRow {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  subtotal: Prisma.Decimal;
}

interface LockedInventoryRow {
  id: string;
  productId: string;
  quantity: number;
}

interface LockedBatchRow {
  id: string;
  quantityReceived: number;
  remainingQuantity: number;
}

const RETURN_DETAIL_SELECT = {
  id: true,
  shopId: true,
  saleId: true,
  userId: true,
  returnNumber: true,
  returnDate: true,
  reason: true,
  totalReturnAmount: true,
  totalRefund: true,
  totalFifoCost: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  sale: {
    select: {
      id: true,
      saleNumber: true,
      saleDate: true,
      totalAmount: true,
      status: true,
      paymentStatus: true,
      userId: true,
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
  items: {
    select: {
      id: true,
      saleItemId: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      subtotal: true,
      fifoCost: true,
      disposition: true,
      restock: true,
      notes: true,
      product: {
        select: {
          name: true,
          sku: true,
          unit: true,
        },
      },
      batchAllocations: {
        select: {
          id: true,
          batchConsumptionId: true,
          inventoryBatchId: true,
          quantity: true,
          unitCost: true,
          disposition: true,
        },
        orderBy: { id: 'asc' },
      },
    },
    orderBy: { id: 'asc' },
  },
  payments: {
    select: {
      id: true,
      amount: true,
      paymentMethod: true,
      paymentDate: true,
      referenceNumber: true,
      status: true,
    },
    orderBy: { paymentDate: 'asc' },
  },
} as const;

type SelectedReturnDetail = Prisma.ReturnGetPayload<{
  select: typeof RETURN_DETAIL_SELECT;
}>;

const RETURN_LIST_SELECT = {
  id: true,
  shopId: true,
  saleId: true,
  userId: true,
  returnNumber: true,
  returnDate: true,
  reason: true,
  totalReturnAmount: true,
  totalRefund: true,
  totalFifoCost: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  sale: {
    select: {
      id: true,
      saleNumber: true,
      totalAmount: true,
      status: true,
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
  _count: {
    select: {
      items: true,
    },
  },
} as const;

type SelectedReturnList = Prisma.ReturnGetPayload<{
  select: typeof RETURN_LIST_SELECT;
}>;

function toNumber2(value: Prisma.Decimal | number | string): number {
  return Number(new Prisma.Decimal(value).toFixed(2));
}

function generateReturnNumber(date: Date): string {
  const ymd = date.toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `RET-${ymd}-${suffix}`;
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

function toReturnDetailDto(row: SelectedReturnDetail): ReturnDetailDto {
  return {
    id: row.id,
    shopId: row.shopId,
    saleId: row.saleId,
    userId: row.userId,
    returnNumber: row.returnNumber,
    returnDate: row.returnDate,
    reason: row.reason,
    totalReturnAmount: toNumber2(row.totalReturnAmount),
    totalRefund: toNumber2(row.totalRefund),
    totalFifoCost: toNumber2(row.totalFifoCost),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sale: {
      id: row.sale.id,
      saleNumber: row.sale.saleNumber,
      saleDate: row.sale.saleDate,
      totalAmount: toNumber2(row.sale.totalAmount),
      status: row.sale.status,
      paymentStatus: row.sale.paymentStatus,
      userId: row.sale.userId,
    },
    processedBy: row.user,
    items: row.items.map((item) => ({
      id: item.id,
      saleItemId: item.saleItemId,
      productId: item.productId,
      productName: item.product.name,
      sku: item.product.sku,
      unit: item.product.unit,
      quantity: item.quantity,
      unitPrice: toNumber2(item.unitPrice),
      subtotal: toNumber2(item.subtotal),
      fifoCost: toNumber2(item.fifoCost),
      disposition: item.disposition,
      restock: item.restock,
      notes: item.notes,
      batchAllocations: item.batchAllocations.map((alloc) => ({
        id: alloc.id,
        batchConsumptionId: alloc.batchConsumptionId,
        inventoryBatchId: alloc.inventoryBatchId,
        quantity: alloc.quantity,
        unitCost: toNumber2(alloc.unitCost),
        disposition: alloc.disposition,
      })),
    })),
    payments: row.payments.map((payment) => ({
      id: payment.id,
      amount: toNumber2(payment.amount),
      paymentMethod: payment.paymentMethod,
      paymentDate: payment.paymentDate,
      referenceNumber: payment.referenceNumber,
      status: payment.status,
    })),
  };
}

function toReturnListItemDto(row: SelectedReturnList): ReturnListItemDto {
  return {
    id: row.id,
    shopId: row.shopId,
    saleId: row.saleId,
    userId: row.userId,
    returnNumber: row.returnNumber,
    returnDate: row.returnDate,
    reason: row.reason,
    totalReturnAmount: toNumber2(row.totalReturnAmount),
    totalRefund: toNumber2(row.totalRefund),
    totalFifoCost: toNumber2(row.totalFifoCost),
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sale: {
      id: row.sale.id,
      saleNumber: row.sale.saleNumber,
      totalAmount: toNumber2(row.sale.totalAmount),
      status: row.sale.status,
    },
    processedBy: row.user,
    _count: row._count,
  };
}

interface PreparedReturnItem {
  saleItemId: string;
  productId: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  subtotal: Prisma.Decimal;
  fifoCost: Prisma.Decimal;
  disposition: ReturnDisposition;
  restock: boolean;
  notes: string | null;
  allocations: Array<{
    batchConsumptionId: string;
    inventoryBatchId: string;
    quantity: number;
    unitCost: Prisma.Decimal;
    disposition: ReturnDisposition;
  }>;
}

export async function createReturn(
  authUser: JwtUserPayload,
  input: CreateReturnInput
): Promise<ReturnDetailDto> {
  const shopId = authUser.shopId;
  const actorUserId = authUser.userId;
  const returnDate = input.returnDate ? new Date(input.returnDate) : new Date();
  const returnNumber = generateReturnNumber(returnDate);

  const created = await prisma.$transaction(async (tx) => {
    // 1. Lock the parent Sale row so concurrent return/payment/cancel requests serialize cleanly
    const lockedSales = await tx.$queryRaw<LockedSaleRow[]>(Prisma.sql`
      SELECT id, "userId", "saleNumber", "totalAmount", status, "paymentStatus"
      FROM sales
      WHERE id = ${input.saleId}::uuid
        AND "shopId" = ${shopId}::uuid
      FOR UPDATE
    `);

    const sale = lockedSales[0];
    if (!sale) {
      throw new AppError(404, 'Sale not found.');
    }

    assertSaleOwnershipForCashier(
      authUser,
      sale.userId,
      'Cashiers can only process returns for their own sales.'
    );

    if (sale.status === SaleStatus.CANCELLED) {
      throw new AppError(409, 'Cancelled sales cannot be returned.');
    }

    if (sale.status === SaleStatus.REFUNDED) {
      throw new AppError(409, 'This sale has already been fully returned and refunded.');
    }

    // 2. Lock all SaleItem rows of this sale in deterministic ID order
    const lockedSaleItems = await tx.$queryRaw<LockedSaleItemRow[]>(Prisma.sql`
      SELECT id, "productId", quantity, "unitPrice", subtotal
      FROM sale_items
      WHERE "saleId" = ${input.saleId}::uuid
        AND "shopId" = ${shopId}::uuid
      ORDER BY id ASC
      FOR UPDATE
    `);

    const saleItemById = new Map<string, LockedSaleItemRow>(
      lockedSaleItems.map((row) => [row.id, row])
    );

    for (const reqItem of input.items) {
      if (!saleItemById.has(reqItem.saleItemId)) {
        throw new AppError(
          404,
          `Sale item ${reqItem.saleItemId} was not found for this sale.`
        );
      }
    }

    // 3. Recalculate already-returned quantities inside transaction
    const existingReturnItems = await tx.returnItem.findMany({
      where: {
        shopId,
        saleItemId: { in: lockedSaleItems.map((si) => si.id) },
        return: {
          shopId,
          saleId: input.saleId,
          status: { not: ReturnStatus.REJECTED },
        },
      },
      select: {
        saleItemId: true,
        quantity: true,
      },
    });

    const returnedBySaleItem = new Map<string, number>();
    let previousTotalReturnedQty = 0;
    for (const ri of existingReturnItems) {
      const qty = Number(ri.quantity);
      previousTotalReturnedQty += qty;
      returnedBySaleItem.set(
        ri.saleItemId,
        (returnedBySaleItem.get(ri.saleItemId) ?? 0) + qty
      );
    }

    let currentReturnTotalQty = 0;
    for (const reqItem of input.items) {
      const saleItem = saleItemById.get(reqItem.saleItemId)!;
      const soldQty = Number(saleItem.quantity);
      const alreadyReturned = returnedBySaleItem.get(reqItem.saleItemId) ?? 0;
      const remainingReturnable = soldQty - alreadyReturned;

      if (reqItem.quantity > remainingReturnable) {
        throw new AppError(
          409,
          `Cannot return ${reqItem.quantity} unit(s) for sale item ${reqItem.saleItemId}; only ${remainingReturnable} returnable unit(s) remain.`
        );
      }
      currentReturnTotalQty += reqItem.quantity;
    }

    const totalSoldQuantity = lockedSaleItems.reduce(
      (sum, si) => sum + Number(si.quantity),
      0
    );
    const isFullReturnNow =
      previousTotalReturnedQty + currentReturnTotalQty >= totalSoldQuantity;

    // 4. Load BatchConsumption history & prior batch allocations for the requested SaleItems
    const requestedSaleItemIds = input.items.map((item) => item.saleItemId);
    const batchConsumptions = await tx.batchConsumption.findMany({
      where: {
        shopId,
        saleItemId: { in: requestedSaleItemIds },
      },
      select: {
        id: true,
        saleItemId: true,
        inventoryBatchId: true,
        quantityConsumed: true,
        unitCost: true,
        inventoryBatch: {
          select: {
            receivedAt: true,
          },
        },
      },
      orderBy: [{ inventoryBatch: { receivedAt: 'asc' } }, { id: 'asc' }],
    });

    const bcIds = batchConsumptions.map((bc) => bc.id);
    const priorAllocations =
      bcIds.length > 0
        ? await tx.returnBatchAllocation.groupBy({
            by: ['batchConsumptionId'],
            where: {
              shopId,
              batchConsumptionId: { in: bcIds },
              returnItem: {
                return: {
                  status: { not: ReturnStatus.REJECTED },
                },
              },
            },
            _sum: {
              quantity: true,
            },
          })
        : [];

    const allocatedByBc = new Map<string, number>();
    for (const agg of priorAllocations) {
      allocatedByBc.set(agg.batchConsumptionId, Number(agg._sum.quantity ?? 0));
    }

    const bcsBySaleItem = new Map<string, typeof batchConsumptions>();
    for (const bc of batchConsumptions) {
      const list = bcsBySaleItem.get(bc.saleItemId) ?? [];
      list.push(bc);
      bcsBySaleItem.set(bc.saleItemId, list);
    }

    // 5. Compute FIFO cost, refund subtotal, batch allocations, and RESTOCK maps
    const preparedItems: PreparedReturnItem[] = [];
    const restockByBatch = new Map<string, number>();
    const restockByProduct = new Map<string, number>();

    let totalReturnAmount = new Prisma.Decimal(0);
    let totalFifoCost = new Prisma.Decimal(0);
    let totalRestockedQty = 0;
    let totalDamagedQty = 0;

    for (const reqItem of input.items) {
      const saleItem = saleItemById.get(reqItem.saleItemId)!;
      const unitPrice = new Prisma.Decimal(saleItem.unitPrice);
      const subtotal = unitPrice.mul(reqItem.quantity).toDecimalPlaces(2);
      const isRestock = reqItem.disposition === ReturnDisposition.RESTOCK;

      const itemBcs = bcsBySaleItem.get(reqItem.saleItemId) ?? [];
      let remainingToAllocate = reqItem.quantity;
      let itemFifoCost = new Prisma.Decimal(0);
      const allocations: PreparedReturnItem['allocations'] = [];

      for (const bc of itemBcs) {
        if (remainingToAllocate <= 0) break;

        const alreadyAllocated = allocatedByBc.get(bc.id) ?? 0;
        const availableCapacity = bc.quantityConsumed - alreadyAllocated;
        if (availableCapacity <= 0) continue;

        const takeQty = Math.min(remainingToAllocate, availableCapacity);
        const bcUnitCost = new Prisma.Decimal(bc.unitCost);

        itemFifoCost = itemFifoCost.add(bcUnitCost.mul(takeQty));
        allocatedByBc.set(bc.id, alreadyAllocated + takeQty);
        remainingToAllocate -= takeQty;

        allocations.push({
          batchConsumptionId: bc.id,
          inventoryBatchId: bc.inventoryBatchId,
          quantity: takeQty,
          unitCost: bcUnitCost,
          disposition: reqItem.disposition,
        });

        if (isRestock) {
          restockByBatch.set(
            bc.inventoryBatchId,
            (restockByBatch.get(bc.inventoryBatchId) ?? 0) + takeQty
          );
        }
      }

      if (remainingToAllocate > 0) {
        throw new AppError(
          409,
          `FIFO batch consumption history for sale item ${reqItem.saleItemId} does not cover ${reqItem.quantity} unit(s).`
        );
      }

      itemFifoCost = itemFifoCost.toDecimalPlaces(2);
      totalReturnAmount = totalReturnAmount.add(subtotal);
      totalFifoCost = totalFifoCost.add(itemFifoCost);

      if (isRestock) {
        totalRestockedQty += reqItem.quantity;
        restockByProduct.set(
          saleItem.productId,
          (restockByProduct.get(saleItem.productId) ?? 0) + reqItem.quantity
        );
      } else {
        totalDamagedQty += reqItem.quantity;
      }

      preparedItems.push({
        saleItemId: saleItem.id,
        productId: saleItem.productId,
        quantity: reqItem.quantity,
        unitPrice,
        subtotal,
        fifoCost: itemFifoCost,
        disposition: reqItem.disposition,
        restock: isRestock,
        notes: reqItem.notes ?? null,
        allocations,
      });
    }

    // 6. Lock Inventory & InventoryBatch rows before restocking (same lock order as Sales: Inventory -> InventoryBatch)
    const restockProductIds = [...restockByProduct.keys()].sort();
    const restockBatchIds = [...restockByBatch.keys()].sort();
    const inventoryBeforeByProduct = new Map<string, number>();

    if (restockProductIds.length > 0) {
      const lockedInventories = await tx.$queryRaw<LockedInventoryRow[]>(Prisma.sql`
        SELECT id, "productId", quantity
        FROM inventories
        WHERE "shopId" = ${shopId}::uuid
          AND "productId" = ANY(${restockProductIds}::uuid[])
        ORDER BY "productId" ASC
        FOR UPDATE
      `);

      for (const row of lockedInventories) {
        inventoryBeforeByProduct.set(row.productId, Number(row.quantity));
      }
    }

    if (restockBatchIds.length > 0) {
      const lockedBatches = await tx.$queryRaw<LockedBatchRow[]>(Prisma.sql`
        SELECT id, "quantityReceived", "remainingQuantity"
        FROM inventory_batches
        WHERE "shopId" = ${shopId}::uuid
          AND id = ANY(${restockBatchIds}::uuid[])
        ORDER BY id ASC
        FOR UPDATE
      `);

      if (lockedBatches.length !== restockBatchIds.length) {
        throw new AppError(409, 'One or more original FIFO batches could not be located.');
      }

      for (const batch of lockedBatches) {
        const restoreQty = restockByBatch.get(batch.id) ?? 0;
        if (batch.remainingQuantity + restoreQty > batch.quantityReceived) {
          throw new AppError(
            409,
            'Batch restoration would exceed original batch quantity received.'
          );
        }
      }
    }

    // 7. Payment safety check: only refund up to completed payments minus prior refunds
    const salePayments = await tx.payment.findMany({
      where: {
        saleId: input.saleId,
        shopId,
      },
      select: {
        amount: true,
        status: true,
        paymentMethod: true,
        paymentDate: true,
      },
      orderBy: [{ paymentDate: 'desc' }, { createdAt: 'desc' }],
    });

    let completedPaid = new Prisma.Decimal(0);
    let alreadyRefunded = new Prisma.Decimal(0);
    let latestCompletedMethod: PaymentMethod | undefined;

    for (const p of salePayments) {
      if (p.status === PaymentStatus.COMPLETED) {
        completedPaid = completedPaid.add(p.amount);
        if (!latestCompletedMethod) {
          latestCompletedMethod = p.paymentMethod;
        }
      } else if (p.status === PaymentStatus.REFUNDED) {
        alreadyRefunded = alreadyRefunded.add(p.amount);
      }
    }

    const eligiblePaidForRefund = completedPaid.sub(alreadyRefunded);
    const clampedEligiblePaid = eligiblePaidForRefund.isNegative()
      ? new Prisma.Decimal(0)
      : eligiblePaidForRefund;
    const actualRefund = Prisma.Decimal.min(totalReturnAmount, clampedEligiblePaid).toDecimalPlaces(
      2
    );

    // 8. Persist Return, ReturnItems, and ReturnBatchAllocations
    const createdReturn = await tx.return.create({
      data: {
        shopId,
        saleId: input.saleId,
        userId: actorUserId,
        returnNumber,
        returnDate,
        reason: input.reason,
        totalReturnAmount: totalReturnAmount.toFixed(2),
        totalRefund: actualRefund.toFixed(2),
        totalFifoCost: totalFifoCost.toFixed(2),
        status: ReturnStatus.COMPLETED,
      },
      select: { id: true },
    });

    for (const prepared of preparedItems) {
      const createdItem = await tx.returnItem.create({
        data: {
          shopId,
          returnId: createdReturn.id,
          saleItemId: prepared.saleItemId,
          productId: prepared.productId,
          quantity: prepared.quantity,
          unitPrice: prepared.unitPrice.toFixed(2),
          subtotal: prepared.subtotal.toFixed(2),
          fifoCost: prepared.fifoCost.toFixed(2),
          disposition: prepared.disposition,
          restock: prepared.restock,
          notes: prepared.notes,
        },
        select: { id: true },
      });

      await tx.returnBatchAllocation.createMany({
        data: prepared.allocations.map((alloc) => ({
          shopId,
          returnItemId: createdItem.id,
          batchConsumptionId: alloc.batchConsumptionId,
          inventoryBatchId: alloc.inventoryBatchId,
          quantity: alloc.quantity,
          unitCost: alloc.unitCost.toFixed(2),
          disposition: alloc.disposition,
        })),
      });
    }

    // 9. Restore original FIFO InventoryBatch quantities and Inventory.quantity ONLY for RESTOCK items
    for (const batchId of restockBatchIds) {
      const restoreQty = restockByBatch.get(batchId)!;
      await tx.inventoryBatch.updateMany({
        where: {
          id: batchId,
          shopId,
        },
        data: {
          remainingQuantity: { increment: restoreQty },
        },
      });
    }

    for (const productId of restockProductIds) {
      const restoreQty = restockByProduct.get(productId)!;
      const previousQuantity = inventoryBeforeByProduct.get(productId) ?? 0;

      await tx.inventory.upsert({
        where: {
          productId_shopId: {
            productId,
            shopId,
          },
        },
        create: {
          shopId,
          productId,
          quantity: restoreQty,
        },
        update: {
          quantity: { increment: restoreQty },
        },
      });

      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId,
          userId: actorUserId,
          movementType: InventoryMovementType.RETURN,
          quantityChange: restoreQty,
          previousQuantity,
          newQuantity: previousQuantity + restoreQty,
          referenceId: createdReturn.id,
          notes: `Restocked from return ${returnNumber} (sale ${sale.saleNumber})`,
          movementDate: returnDate,
        },
      });
    }

    // 9b. Sync StockAlerts ONLY for RESTOCK products (DAMAGED items never touch sellable inventory or alerts)
    if (restockProductIds.length > 0) {
      await syncStockAlertsForProducts(tx, {
        shopId,
        productIds: restockProductIds,
        actorUserId,
        timestamp: returnDate,
      });
    }

    // 10. Create REFUNDED payment reversal row (preserving original COMPLETED payments untouched)
    if (actualRefund.gt(0)) {
      const refundMethod = input.refundMethod ?? latestCompletedMethod ?? PaymentMethod.CASH;
      const refundPayment = await tx.payment.create({
        data: {
          shopId,
          saleId: input.saleId,
          returnId: createdReturn.id,
          userId: actorUserId,
          amount: actualRefund.toFixed(2),
          paymentMethod: refundMethod,
          paymentDate: returnDate,
          referenceNumber: input.refundReference ?? `REF-${returnNumber}`,
          notes: `Refund for return ${returnNumber} (sale ${sale.saleNumber})`,
          status: PaymentStatus.REFUNDED,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          shopId,
          userId: actorUserId,
          action: 'PAYMENT_REFUNDED',
          entity: 'Payment',
          entityId: refundPayment.id,
          description: `Issued ${refundMethod} refund of ${actualRefund.toFixed(2)} for return ${returnNumber} on sale ${sale.saleNumber}.`,
        },
      });
    }

    // 11. Update Sale lifecycle status (PARTIAL vs REFUNDED) without mutating historical amounts
    await tx.sale.update({
      where: {
        id_shopId: {
          id: input.saleId,
          shopId,
        },
      },
      data: {
        status: isFullReturnNow ? SaleStatus.REFUNDED : SaleStatus.PARTIAL,
      },
    });

    // 12. Audit logs for Return creation, Inventory restoration, and Damaged return tracking
    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'RETURN_CREATED',
        entity: 'Return',
        entityId: createdReturn.id,
        description: `Processed return ${returnNumber} for sale ${sale.saleNumber} (return value: ${totalReturnAmount.toFixed(2)}, refund issued: ${actualRefund.toFixed(2)}, restocked: ${totalRestockedQty}, damaged: ${totalDamagedQty}).`,
      },
    });

    if (totalRestockedQty > 0) {
      await tx.auditLog.create({
        data: {
          shopId,
          userId: actorUserId,
          action: 'INVENTORY_RESTORED_FROM_RETURN',
          entity: 'Return',
          entityId: createdReturn.id,
          description: `Restored ${totalRestockedQty} unit(s) across ${restockBatchIds.length} original FIFO batch(es) from return ${returnNumber}.`,
        },
      });
    }

    if (totalDamagedQty > 0) {
      await tx.auditLog.create({
        data: {
          shopId,
          userId: actorUserId,
          action: 'DAMAGED_RETURN_RECORDED',
          entity: 'Return',
          entityId: createdReturn.id,
          description: `Recorded ${totalDamagedQty} damaged unit(s) from return ${returnNumber}; sellable inventory and FIFO batch quantities were not increased.`,
        },
      });
    }

    return tx.return.findFirstOrThrow({
      where: {
        id: createdReturn.id,
        shopId,
      },
      select: RETURN_DETAIL_SELECT,
    });
  });

  return toReturnDetailDto(created);
}

export async function listReturns(
  shopId: string,
  query: ListReturnsQuery
): Promise<{
  returns: ReturnListItemDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const where: Prisma.ReturnWhereInput = {
    shopId,
  };

  if (query.saleId) {
    where.saleId = query.saleId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.disposition) {
    where.items = {
      some: {
        disposition: query.disposition,
      },
    };
  }

  if (query.search) {
    where.OR = [
      { returnNumber: { contains: query.search, mode: 'insensitive' } },
      { reason: { contains: query.search, mode: 'insensitive' } },
      { sale: { saleNumber: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  if (query.startDate || query.endDate) {
    where.returnDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const total = await prisma.return.count({ where });
  const rows = await prisma.return.findMany({
    where,
    select: RETURN_LIST_SELECT,
    orderBy: [{ [query.sortBy]: query.order }, { id: query.order }],
    skip,
    take: query.limit,
  });

  return {
    returns: rows.map(toReturnListItemDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getReturnById(
  authUser: JwtUserPayload,
  returnId: string
): Promise<ReturnDetailDto> {
  const found = await prisma.return.findFirst({
    where: {
      id: returnId,
      shopId: authUser.shopId,
    },
    select: RETURN_DETAIL_SELECT,
  });

  if (!found) {
    throw new AppError(404, 'Return not found.');
  }

  assertSaleOwnershipForCashier(
    authUser,
    found.sale.userId,
    'Cashiers can only view returns for their own sales.'
  );

  return toReturnDetailDto(found);
}

export async function getSaleReturns(
  authUser: JwtUserPayload,
  saleId: string
): Promise<{
  summary: SaleReturnSummaryDto;
  returns: ReturnDetailDto[];
}> {
  const summary = await getSaleReturnSummary(authUser, saleId);

  const rows = await prisma.return.findMany({
    where: {
      saleId,
      shopId: authUser.shopId,
    },
    select: RETURN_DETAIL_SELECT,
    orderBy: [{ returnDate: 'asc' }, { createdAt: 'asc' }],
  });

  return {
    summary,
    returns: rows.map(toReturnDetailDto),
  };
}

export async function getSaleReturnSummary(
  authUser: JwtUserPayload,
  saleId: string
): Promise<SaleReturnSummaryDto> {
  const shopId = authUser.shopId;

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
      paymentStatus: true,
      items: {
        select: {
          id: true,
          productId: true,
          quantity: true,
          unitPrice: true,
          product: {
            select: {
              name: true,
              sku: true,
              unit: true,
            },
          },
        },
        orderBy: { id: 'asc' },
      },
      payments: {
        select: {
          amount: true,
          status: true,
        },
      },
      _count: {
        select: {
          returns: true,
        },
      },
    },
  });

  if (!sale) {
    throw new AppError(404, 'Sale not found.');
  }

  assertSaleOwnershipForCashier(
    authUser,
    sale.userId,
    'Cashiers can only view return eligibility for their own sales.'
  );

  const validReturnItems = await prisma.returnItem.findMany({
    where: {
      shopId,
      saleItemId: { in: sale.items.map((item) => item.id) },
      return: {
        shopId,
        saleId,
        status: { not: ReturnStatus.REJECTED },
      },
    },
    select: {
      saleItemId: true,
      quantity: true,
      disposition: true,
    },
  });

  const statsBySaleItem = new Map<
    string,
    { returned: number; restocked: number; damaged: number }
  >();
  for (const ri of validReturnItems) {
    const entry = statsBySaleItem.get(ri.saleItemId) ?? {
      returned: 0,
      restocked: 0,
      damaged: 0,
    };
    entry.returned += ri.quantity;
    if (ri.disposition === ReturnDisposition.RESTOCK) {
      entry.restocked += ri.quantity;
    } else {
      entry.damaged += ri.quantity;
    }
    statsBySaleItem.set(ri.saleItemId, entry);
  }

  let completedPaid = new Prisma.Decimal(0);
  let alreadyRefunded = new Prisma.Decimal(0);
  for (const p of sale.payments) {
    if (p.status === PaymentStatus.COMPLETED) {
      completedPaid = completedPaid.add(p.amount);
    } else if (p.status === PaymentStatus.REFUNDED) {
      alreadyRefunded = alreadyRefunded.add(p.amount);
    }
  }

  const refundableDiff = completedPaid.sub(alreadyRefunded);
  const refundableBalance = refundableDiff.isNegative()
    ? new Prisma.Decimal(0)
    : refundableDiff;

  let totalSoldQuantity = 0;
  let totalReturnedQuantity = 0;

  const items: SaleReturnSummaryItemDto[] = sale.items.map((si) => {
    const stats = statsBySaleItem.get(si.id) ?? {
      returned: 0,
      restocked: 0,
      damaged: 0,
    };
    const remainingQty = Math.max(0, si.quantity - stats.returned);
    totalSoldQuantity += si.quantity;
    totalReturnedQuantity += stats.returned;

    return {
      saleItemId: si.id,
      productId: si.productId,
      productName: si.product.name,
      sku: si.product.sku,
      unit: si.product.unit,
      soldQuantity: si.quantity,
      returnedQuantity: stats.returned,
      restockedQuantity: stats.restocked,
      damagedQuantity: stats.damaged,
      remainingQuantity: remainingQty,
      unitPrice: toNumber2(si.unitPrice),
      returnableAmount: toNumber2(new Prisma.Decimal(si.unitPrice).mul(remainingQty)),
    };
  });

  const remainingReturnableQuantity = Math.max(0, totalSoldQuantity - totalReturnedQuantity);
  const isFullyReturned = totalSoldQuantity > 0 && remainingReturnableQuantity === 0;
  const canReturn =
    sale.status !== SaleStatus.CANCELLED &&
    sale.status !== SaleStatus.REFUNDED &&
    remainingReturnableQuantity > 0;

  return {
    saleId: sale.id,
    saleNumber: sale.saleNumber,
    saleStatus: sale.status,
    paymentStatus: sale.paymentStatus,
    saleTotalAmount: toNumber2(sale.totalAmount),
    completedPaidAmount: toNumber2(completedPaid),
    alreadyRefundedAmount: toNumber2(alreadyRefunded),
    refundablePaidBalance: toNumber2(refundableBalance),
    totalSoldQuantity,
    totalReturnedQuantity,
    remainingReturnableQuantity,
    isFullyReturned,
    canReturn,
    returnsCount: sale._count.returns,
    items,
  };
}
