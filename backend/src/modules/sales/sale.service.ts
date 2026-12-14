import crypto from 'node:crypto';
import { prisma } from '../../config/database';
import {
  InventoryMovementType,
  PaymentStatus,
  Prisma,
  ProductStatus,
  SaleStatus,
  UserRole,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { syncStockAlertsForProducts } from '../alerts/alert.service';
import type { JwtUserPayload } from '../auth/auth.types';
import type { CreateSaleInput, ListSalesQuery } from './sale.validation';

export interface BatchConsumptionDto {
  id: string;
  inventoryBatchId: string;
  quantityConsumed: number;
  unitCost: number;
  lineCost: number;
  receivedAt: Date;
}

export interface SaleItemDto {
  id: string;
  saleId: string;
  productId: string;
  product: {
    id: string;
    name: string;
    sku: string;
    unit: string;
  };
  quantity: number;
  unitPrice: number;
  subtotal: number;
  fifoCost: number;
  batchConsumptions: BatchConsumptionDto[];
}

export interface SaleDetailDto {
  id: string;
  shopId: string;
  userId: string;
  saleNumber: string;
  saleDate: Date;
  subtotal: number;
  discount: number;
  totalAmount: number;
  totalCogs: number;
  profit: number;
  notes: string | null;
  status: SaleStatus;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  cashier: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
  items: SaleItemDto[];
}

export interface SaleListItemDto {
  id: string;
  shopId: string;
  userId: string;
  saleNumber: string;
  saleDate: Date;
  subtotal: number;
  discount: number;
  totalAmount: number;
  totalCogs: number;
  profit: number;
  notes: string | null;
  status: SaleStatus;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  cashier: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  };
  _count: {
    items: number;
  };
}

export interface SaleReceiptDto {
  shop: {
    id: string;
    shopName: string;
    email: string;
    phone: string;
    address: string | null;
  };
  saleId: string;
  saleNumber: string;
  saleDate: Date;
  status: SaleStatus;
  cashier: {
    id: string;
    fullName: string;
  };
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    unit: string;
    quantity: number;
    unitSellingPrice: number;
    subtotal: number;
  }>;
  subtotal: number;
  discount: number;
  totalAmount: number;
  notes: string | null;
  paymentSummary: {
    totalPaid: number;
    balanceDue: number;
    paymentsCount: number;
    payments: Array<{
      id: string;
      amount: number;
      paymentMethod: string;
      paymentDate: Date;
      referenceNumber: string | null;
      status: PaymentStatus;
    }>;
  };
}

interface LockedInventoryRow {
  id: string;
  productId: string;
  quantity: number;
}

interface LockedBatchRow {
  id: string;
  productId: string;
  remainingQuantity: number;
  unitCost: Prisma.Decimal;
  receivedAt: Date;
}

const SALE_DETAIL_SELECT = {
  id: true,
  shopId: true,
  userId: true,
  saleNumber: true,
  saleDate: true,
  subtotal: true,
  discount: true,
  totalAmount: true,
  totalCogs: true,
  profit: true,
  notes: true,
  status: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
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
      saleId: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      subtotal: true,
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
          unit: true,
        },
      },
      batchConsumptions: {
        select: {
          id: true,
          inventoryBatchId: true,
          quantityConsumed: true,
          unitCost: true,
          inventoryBatch: {
            select: {
              receivedAt: true,
            },
          },
        },
      },
    },
  },
} as const;

const SALE_LIST_SELECT = {
  id: true,
  shopId: true,
  userId: true,
  saleNumber: true,
  saleDate: true,
  subtotal: true,
  discount: true,
  totalAmount: true,
  totalCogs: true,
  profit: true,
  notes: true,
  status: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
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

type SelectedSaleDetail = Prisma.SaleGetPayload<{ select: typeof SALE_DETAIL_SELECT }>;
type SelectedSaleList = Prisma.SaleGetPayload<{ select: typeof SALE_LIST_SELECT }>;

function toNumber2(value: Prisma.Decimal): number {
  return Number(value.toFixed(2));
}

function mapSaleItems(items: SelectedSaleDetail['items']): SaleItemDto[] {
  return items.map((item) => {
    let itemCogs = new Prisma.Decimal(0);
    const consumptions: BatchConsumptionDto[] = item.batchConsumptions.map((bc) => {
      const unitCost = new Prisma.Decimal(bc.unitCost);
      const lineCost = unitCost.mul(bc.quantityConsumed);
      itemCogs = itemCogs.add(lineCost);
      return {
        id: bc.id,
        inventoryBatchId: bc.inventoryBatchId,
        quantityConsumed: bc.quantityConsumed,
        unitCost: toNumber2(unitCost),
        lineCost: toNumber2(lineCost),
        receivedAt: bc.inventoryBatch.receivedAt,
      };
    });

    return {
      id: item.id,
      saleId: item.saleId,
      productId: item.productId,
      product: item.product,
      quantity: item.quantity,
      unitPrice: toNumber2(item.unitPrice),
      subtotal: toNumber2(item.subtotal),
      fifoCost: toNumber2(itemCogs),
      batchConsumptions: consumptions,
    };
  });
}

function toSaleDetailDto(row: SelectedSaleDetail): SaleDetailDto {
  return {
    id: row.id,
    shopId: row.shopId,
    userId: row.userId,
    saleNumber: row.saleNumber,
    saleDate: row.saleDate,
    subtotal: toNumber2(row.subtotal),
    discount: toNumber2(row.discount),
    totalAmount: toNumber2(row.totalAmount),
    totalCogs: toNumber2(row.totalCogs),
    profit: toNumber2(row.profit),
    notes: row.notes,
    status: row.status,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    cashier: row.user,
    items: mapSaleItems(row.items),
  };
}

function toSaleListItemDto(row: SelectedSaleList): SaleListItemDto {
  return {
    id: row.id,
    shopId: row.shopId,
    userId: row.userId,
    saleNumber: row.saleNumber,
    saleDate: row.saleDate,
    subtotal: toNumber2(row.subtotal),
    discount: toNumber2(row.discount),
    totalAmount: toNumber2(row.totalAmount),
    totalCogs: toNumber2(row.totalCogs),
    profit: toNumber2(row.profit),
    notes: row.notes,
    status: row.status,
    cancelledAt: row.cancelledAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    cashier: row.user,
    _count: row._count,
  };
}

function generateSaleNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SALE-${datePart}-${randomPart}`;
}

function parseEndDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

function assertSaleReadAccess(
  authUser: JwtUserPayload,
  saleUserId: string
): void {
  if (authUser.role === UserRole.CASHIER && saleUserId !== authUser.userId) {
    throw new AppError(403, 'Cashiers are only authorized to access their own sales.');
  }
}

export async function createSale(
  shopId: string,
  actorUserId: string,
  input: CreateSaleInput
): Promise<SaleDetailDto> {
  const uniqueProductIds = [...new Set(input.items.map((item) => item.productId))].sort();

  const requestedByProduct = new Map<string, number>();
  for (const item of input.items) {
    requestedByProduct.set(
      item.productId,
      (requestedByProduct.get(item.productId) ?? 0) + item.quantity
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    // 1. Verify all products belong to authenticated shop and are ACTIVE
    const products = await tx.product.findMany({
      where: {
        id: { in: uniqueProductIds },
        shopId,
      },
      select: {
        id: true,
        name: true,
        sellingPrice: true,
        status: true,
      },
    });

    if (products.length !== uniqueProductIds.length) {
      throw new AppError(404, 'One or more products were not found in your shop.');
    }

    const productById = new Map(products.map((p) => [p.id, p]));
    for (const product of products) {
      if (product.status !== ProductStatus.ACTIVE) {
        throw new AppError(
          400,
          `Product "${product.name}" is not ACTIVE and cannot be sold.`
        );
      }
    }

    // 2. Lock Inventory rows in deterministic productId order to prevent concurrent overselling
    const lockedInventories = await tx.$queryRaw<LockedInventoryRow[]>(Prisma.sql`
      SELECT id, "productId", quantity
      FROM inventories
      WHERE "shopId" = ${shopId}::uuid
        AND "productId" = ANY(${uniqueProductIds}::uuid[])
      ORDER BY "productId" ASC
      FOR UPDATE
    `);

    const inventoryByProduct = new Map(
      lockedInventories.map((row) => [row.productId, Number(row.quantity)])
    );

    for (const productId of uniqueProductIds) {
      const product = productById.get(productId)!;
      const available = inventoryByProduct.get(productId) ?? 0;
      const requested = requestedByProduct.get(productId)!;

      if (available < requested) {
        throw new AppError(
          409,
          `Insufficient stock for product "${product.name}". Available: ${available}, requested: ${requested}.`
        );
      }
    }

    // 3. Lock available FIFO InventoryBatch rows (oldest receivedAt ASC, id ASC)
    const lockedBatches = await tx.$queryRaw<LockedBatchRow[]>(Prisma.sql`
      SELECT id, "productId", "remainingQuantity", "unitCost", "receivedAt"
      FROM inventory_batches
      WHERE "shopId" = ${shopId}::uuid
        AND "productId" = ANY(${uniqueProductIds}::uuid[])
        AND "remainingQuantity" > 0
      ORDER BY "productId" ASC, "receivedAt" ASC, id ASC
      FOR UPDATE
    `);

    const batchesByProduct = new Map<
      string,
      Array<{ id: string; remainingQuantity: number; unitCost: Prisma.Decimal }>
    >();
    for (const batch of lockedBatches) {
      const list = batchesByProduct.get(batch.productId) ?? [];
      list.push({
        id: batch.id,
        remainingQuantity: Number(batch.remainingQuantity),
        unitCost: new Prisma.Decimal(batch.unitCost),
      });
      batchesByProduct.set(batch.productId, list);
    }

    // 4. Compute line subtotals, FIFO batch consumptions, COGS, and profit using Prisma.Decimal
    let saleSubtotal = new Prisma.Decimal(0);
    let saleCogs = new Prisma.Decimal(0);
    const batchDecrementMap = new Map<string, number>();

    const preparedItems: Array<{
      productId: string;
      quantity: number;
      unitPrice: string;
      subtotal: string;
      consumptions: Array<{
        inventoryBatchId: string;
        quantityConsumed: number;
        unitCost: string;
      }>;
    }> = [];

    for (const item of input.items) {
      const product = productById.get(item.productId)!;
      const unitPrice = new Prisma.Decimal(product.sellingPrice);
      const lineSubtotal = unitPrice.mul(item.quantity);
      saleSubtotal = saleSubtotal.add(lineSubtotal);

      const productBatches = batchesByProduct.get(item.productId) ?? [];
      let remainingToConsume = item.quantity;
      const consumptions: Array<{
        inventoryBatchId: string;
        quantityConsumed: number;
        unitCost: string;
      }> = [];

      for (const batch of productBatches) {
        if (batch.remainingQuantity <= 0) {
          continue;
        }
        const take = Math.min(remainingToConsume, batch.remainingQuantity);
        batch.remainingQuantity -= take;
        remainingToConsume -= take;

        batchDecrementMap.set(
          batch.id,
          (batchDecrementMap.get(batch.id) ?? 0) + take
        );

        saleCogs = saleCogs.add(batch.unitCost.mul(take));
        consumptions.push({
          inventoryBatchId: batch.id,
          quantityConsumed: take,
          unitCost: batch.unitCost.toFixed(2),
        });

        if (remainingToConsume === 0) {
          break;
        }
      }

      if (remainingToConsume > 0) {
        throw new AppError(
          409,
          `Insufficient FIFO batch stock available for product "${product.name}".`
        );
      }

      preparedItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: unitPrice.toFixed(2),
        subtotal: lineSubtotal.toFixed(2),
        consumptions,
      });
    }

    const totalAmount = saleSubtotal;
    const profit = totalAmount.sub(saleCogs);
    const saleDate = new Date();
    const saleNumber = generateSaleNumber();

    // 5. Persist Sale, SaleItems, and BatchConsumptions
    const sale = await tx.sale.create({
      data: {
        shopId,
        userId: actorUserId,
        saleNumber,
        saleDate,
        subtotal: saleSubtotal.toFixed(2),
        discount: '0.00',
        totalAmount: totalAmount.toFixed(2),
        totalCogs: saleCogs.toFixed(2),
        profit: profit.toFixed(2),
        notes: input.notes ?? null,
        status: SaleStatus.COMPLETED,
      },
      select: { id: true },
    });

    for (const prepared of preparedItems) {
      const saleItem = await tx.saleItem.create({
        data: {
          shopId,
          saleId: sale.id,
          productId: prepared.productId,
          quantity: prepared.quantity,
          unitPrice: prepared.unitPrice,
          subtotal: prepared.subtotal,
        },
        select: { id: true },
      });

      await tx.batchConsumption.createMany({
        data: prepared.consumptions.map((c) => ({
          shopId,
          saleItemId: saleItem.id,
          inventoryBatchId: c.inventoryBatchId,
          quantityConsumed: c.quantityConsumed,
          unitCost: c.unitCost,
        })),
      });
    }

    // 6. Atomically decrement InventoryBatch.remainingQuantity (guard >= consumed)
    for (const [batchId, consumedQty] of batchDecrementMap.entries()) {
      const updatedBatch = await tx.inventoryBatch.updateMany({
        where: {
          id: batchId,
          shopId,
          remainingQuantity: { gte: consumedQty },
        },
        data: {
          remainingQuantity: { decrement: consumedQty },
        },
      });

      if (updatedBatch.count !== 1) {
        throw new AppError(409, 'Concurrent inventory batch conflict. Please retry.');
      }
    }

    // 7. Atomically decrement Inventory.quantity & write SALE InventoryMovements
    for (const productId of uniqueProductIds) {
      const qtySold = requestedByProduct.get(productId)!;
      const previousQuantity = inventoryByProduct.get(productId)!;

      const updatedInv = await tx.inventory.updateMany({
        where: {
          productId,
          shopId,
          quantity: { gte: qtySold },
        },
        data: {
          quantity: { decrement: qtySold },
        },
      });

      if (updatedInv.count !== 1) {
        throw new AppError(409, 'Concurrent inventory stock conflict. Please retry.');
      }

      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId,
          userId: actorUserId,
          movementType: InventoryMovementType.SALE,
          quantityChange: -qtySold,
          previousQuantity,
          newQuantity: previousQuantity - qtySold,
          referenceId: sale.id,
          notes: `Sold via ${saleNumber}`,
          movementDate: saleDate,
        },
      });
    }

    // 7b. Sync StockAlerts atomically based on post-sale Inventory.quantity
    await syncStockAlertsForProducts(tx, {
      shopId,
      productIds: uniqueProductIds,
      actorUserId,
      timestamp: saleDate,
    });

    // 8. Record AuditLog
    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SALE_CREATED',
        entity: 'Sale',
        entityId: sale.id,
        description: `Processed sale ${saleNumber} (total: ${totalAmount.toFixed(2)}, COGS: ${saleCogs.toFixed(2)}, profit: ${profit.toFixed(2)}).`,
      },
    });

    return tx.sale.findFirstOrThrow({
      where: { id: sale.id, shopId },
      select: SALE_DETAIL_SELECT,
    });
  });

  return toSaleDetailDto(created);
}

export async function listSales(
  authUser: JwtUserPayload,
  query: ListSalesQuery
): Promise<{
  sales: SaleListItemDto[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  if (
    authUser.role === UserRole.CASHIER &&
    query.userId &&
    query.userId !== authUser.userId
  ) {
    throw new AppError(403, 'Cashiers can only view their own sales.');
  }

  const where: Prisma.SaleWhereInput = {
    shopId: authUser.shopId,
  };

  if (authUser.role === UserRole.CASHIER) {
    where.userId = authUser.userId;
  } else if (query.userId) {
    where.userId = query.userId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.saleNumber = {
      contains: query.search,
      mode: 'insensitive',
    };
  }

  if (query.startDate || query.endDate) {
    where.saleDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const total = await prisma.sale.count({ where });
  const rows = await prisma.sale.findMany({
    where,
    select: SALE_LIST_SELECT,
    orderBy: { [query.sortBy]: query.order },
    skip,
    take: query.limit,
  });

  return {
    sales: rows.map(toSaleListItemDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getSaleById(
  authUser: JwtUserPayload,
  saleId: string
): Promise<SaleDetailDto> {
  const sale = await prisma.sale.findFirst({
    where: {
      id: saleId,
      shopId: authUser.shopId,
    },
    select: SALE_DETAIL_SELECT,
  });

  if (!sale) {
    throw new AppError(404, 'Sale not found.');
  }

  assertSaleReadAccess(authUser, sale.userId);

  return toSaleDetailDto(sale);
}

export async function getSaleItems(
  authUser: JwtUserPayload,
  saleId: string
): Promise<{ saleId: string; saleNumber: string; items: SaleItemDto[] }> {
  const sale = await prisma.sale.findFirst({
    where: {
      id: saleId,
      shopId: authUser.shopId,
    },
    select: {
      id: true,
      userId: true,
      saleNumber: true,
      items: SALE_DETAIL_SELECT.items,
    },
  });

  if (!sale) {
    throw new AppError(404, 'Sale not found.');
  }

  assertSaleReadAccess(authUser, sale.userId);

  return {
    saleId: sale.id,
    saleNumber: sale.saleNumber,
    items: mapSaleItems(sale.items),
  };
}

export async function getSaleReceipt(
  authUser: JwtUserPayload,
  saleId: string
): Promise<SaleReceiptDto> {
  const sale = await prisma.sale.findFirst({
    where: {
      id: saleId,
      shopId: authUser.shopId,
    },
    select: {
      id: true,
      userId: true,
      saleNumber: true,
      saleDate: true,
      subtotal: true,
      discount: true,
      totalAmount: true,
      notes: true,
      status: true,
      shop: {
        select: {
          id: true,
          shopName: true,
          email: true,
          phone: true,
          address: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
        },
      },
      items: {
        select: {
          productId: true,
          quantity: true,
          unitPrice: true,
          subtotal: true,
          product: {
            select: {
              name: true,
              sku: true,
              unit: true,
            },
          },
        },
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
    },
  });

  if (!sale) {
    throw new AppError(404, 'Sale not found.');
  }

  assertSaleReadAccess(authUser, sale.userId);

  let totalPaidDecimal = new Prisma.Decimal(0);
  const paymentDtos = sale.payments.map((p) => {
    const amountDec = new Prisma.Decimal(p.amount);
    if (p.status === PaymentStatus.COMPLETED) {
      totalPaidDecimal = totalPaidDecimal.add(amountDec);
    }
    return {
      id: p.id,
      amount: toNumber2(amountDec),
      paymentMethod: p.paymentMethod,
      paymentDate: p.paymentDate,
      referenceNumber: p.referenceNumber,
      status: p.status,
    };
  });

  const totalAmountDec = new Prisma.Decimal(sale.totalAmount);
  const balanceDueDec = totalAmountDec.sub(totalPaidDecimal);

  return {
    shop: sale.shop,
    saleId: sale.id,
    saleNumber: sale.saleNumber,
    saleDate: sale.saleDate,
    status: sale.status,
    cashier: sale.user,
    items: sale.items.map((item) => ({
      productId: item.productId,
      productName: item.product.name,
      sku: item.product.sku,
      unit: item.product.unit,
      quantity: item.quantity,
      unitSellingPrice: toNumber2(item.unitPrice),
      subtotal: toNumber2(item.subtotal),
    })),
    subtotal: toNumber2(sale.subtotal),
    discount: toNumber2(sale.discount),
    totalAmount: toNumber2(totalAmountDec),
    notes: sale.notes,
    paymentSummary: {
      totalPaid: toNumber2(totalPaidDecimal),
      balanceDue: balanceDueDec.isNegative() ? 0 : toNumber2(balanceDueDec),
      paymentsCount: paymentDtos.length,
      payments: paymentDtos,
    },
  };
}

export async function cancelSale(
  shopId: string,
  actorUserId: string,
  saleId: string
): Promise<SaleDetailDto> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const cancelTime = new Date();

    const sale = await tx.sale.findFirst({
      where: {
        id: saleId,
        shopId,
      },
      select: {
        id: true,
        saleNumber: true,
        status: true,
        items: {
          select: {
            id: true,
            productId: true,
            quantity: true,
            batchConsumptions: {
              select: {
                inventoryBatchId: true,
                quantityConsumed: true,
              },
            },
          },
        },
      },
    });

    if (!sale) {
      throw new AppError(404, 'Sale not found.');
    }

    if (sale.status === SaleStatus.CANCELLED) {
      throw new AppError(409, 'Sale is already cancelled.');
    }

    if (sale.status === SaleStatus.REFUNDED) {
      throw new AppError(409, 'Refunded sales cannot be cancelled.');
    }

    const returnCount = await tx.return.count({
      where: { saleId, shopId },
    });
    if (returnCount > 0) {
      throw new AppError(
        409,
        'Cannot cancel a sale that has associated return records.'
      );
    }

    const activePaymentCount = await tx.payment.count({
      where: {
        saleId,
        shopId,
        status: { in: [PaymentStatus.COMPLETED, PaymentStatus.PENDING] },
      },
    });
    if (activePaymentCount > 0) {
      throw new AppError(
        409,
        'Cannot cancel a sale with active or completed payments until payment voiding or refund is processed.'
      );
    }

    // Atomic conditional status transition to prevent concurrent double cancellation
    const transition = await tx.sale.updateMany({
      where: {
        id: saleId,
        shopId,
        status: { notIn: [SaleStatus.CANCELLED, SaleStatus.REFUNDED] },
      },
      data: {
        status: SaleStatus.CANCELLED,
        cancelledAt: cancelTime,
      },
    });

    if (transition.count === 0) {
      throw new AppError(409, 'Sale has already been cancelled or refunded.');
    }

    const restoreByProduct = new Map<string, number>();
    const restoreByBatch = new Map<string, number>();

    for (const item of sale.items) {
      restoreByProduct.set(
        item.productId,
        (restoreByProduct.get(item.productId) ?? 0) + item.quantity
      );
      for (const bc of item.batchConsumptions) {
        restoreByBatch.set(
          bc.inventoryBatchId,
          (restoreByBatch.get(bc.inventoryBatchId) ?? 0) + bc.quantityConsumed
        );
      }
    }

    const productIds = [...restoreByProduct.keys()].sort();
    const lockedInventories = await tx.$queryRaw<LockedInventoryRow[]>(Prisma.sql`
      SELECT id, "productId", quantity
      FROM inventories
      WHERE "shopId" = ${shopId}::uuid
        AND "productId" = ANY(${productIds}::uuid[])
      ORDER BY "productId" ASC
      FOR UPDATE
    `);

    const inventoryByProduct = new Map(
      lockedInventories.map((row) => [row.productId, Number(row.quantity)])
    );

    // Restore exact original FIFO batch remaining quantities
    for (const [batchId, qtyToRestore] of restoreByBatch.entries()) {
      await tx.inventoryBatch.updateMany({
        where: {
          id: batchId,
          shopId,
        },
        data: {
          remainingQuantity: { increment: qtyToRestore },
        },
      });
    }

    // Restore Inventory quantities & record SALE_CANCELLED movements
    for (const productId of productIds) {
      const qtyToRestore = restoreByProduct.get(productId)!;
      const previousQuantity = inventoryByProduct.get(productId) ?? 0;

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
          quantity: qtyToRestore,
        },
        update: {
          quantity: { increment: qtyToRestore },
        },
      });

      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId,
          userId: actorUserId,
          movementType: InventoryMovementType.SALE_CANCELLED,
          quantityChange: qtyToRestore,
          previousQuantity,
          newQuantity: previousQuantity + qtyToRestore,
          referenceId: sale.id,
          notes: `Cancelled sale ${sale.saleNumber}`,
          movementDate: cancelTime,
        },
      });
    }

    await syncStockAlertsForProducts(tx, {
      shopId,
      productIds,
      actorUserId,
      timestamp: cancelTime,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SALE_CANCELLED',
        entity: 'Sale',
        entityId: sale.id,
        description: `Cancelled sale ${sale.saleNumber} and restored FIFO inventory quantities.`,
      },
    });

    return tx.sale.findFirstOrThrow({
      where: { id: sale.id, shopId },
      select: SALE_DETAIL_SELECT,
    });
  });

  return toSaleDetailDto(cancelled);
}
