import { prisma } from '../../config/database';
import {
  InventoryMovementType,
  Prisma,
  ProductStatus,
  PurchaseStatus,
  SupplierStatus,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { syncStockAlertsForProducts } from '../alerts/alert.service';
import type {
  CreatePurchaseInput,
  ListPurchasesQuery,
  PurchaseItemInput,
  UpdatePurchaseInput,
} from './purchase.validation';

export interface PurchaseItemDto {
  id: string;
  purchaseId: string;
  productId: string;
  product: {
    id: string;
    name: string;
    sku: string;
    unit: string;
  };
  quantity: number;
  unitCost: number;
  subtotal: number;
  inventoryBatch: {
    id: string;
    quantityReceived: number;
    remainingQuantity: number;
    unitCost: number;
    receivedAt: Date;
  } | null;
}

export interface PurchaseDto {
  id: string;
  shopId: string;
  supplierId: string;
  userId: string;
  referenceNumber: string | null;
  purchaseDate: Date;
  totalAmount: number;
  status: PurchaseStatus;
  receivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  supplier: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
  };
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  };
  items: PurchaseItemDto[];
}

export interface PurchaseListItemDto {
  id: string;
  shopId: string;
  supplierId: string;
  userId: string;
  referenceNumber: string | null;
  purchaseDate: Date;
  totalAmount: number;
  status: PurchaseStatus;
  receivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  supplier: {
    id: string;
    name: string;
    phone: string;
  };
  user: {
    id: string;
    fullName: string;
  };
  _count: {
    items: number;
  };
}

export interface PaginatedPurchasesResult {
  purchases: PurchaseListItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const PURCHASE_DETAIL_SELECT = {
  id: true,
  shopId: true,
  supplierId: true,
  userId: true,
  referenceNumber: true,
  purchaseDate: true,
  totalAmount: true,
  status: true,
  receivedAt: true,
  createdAt: true,
  updatedAt: true,
  supplier: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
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
      purchaseId: true,
      productId: true,
      quantity: true,
      unitCost: true,
      subtotal: true,
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
          unit: true,
        },
      },
      inventoryBatch: {
        select: {
          id: true,
          quantityReceived: true,
          remainingQuantity: true,
          unitCost: true,
          receivedAt: true,
        },
      },
    },
  },
} as const;

const PURCHASE_LIST_SELECT = {
  id: true,
  shopId: true,
  supplierId: true,
  userId: true,
  referenceNumber: true,
  purchaseDate: true,
  totalAmount: true,
  status: true,
  receivedAt: true,
  createdAt: true,
  updatedAt: true,
  supplier: {
    select: {
      id: true,
      name: true,
      phone: true,
    },
  },
  user: {
    select: {
      id: true,
      fullName: true,
    },
  },
  _count: {
    select: {
      items: true,
    },
  },
} as const;

type SelectedPurchaseDetail = Prisma.PurchaseGetPayload<{
  select: typeof PURCHASE_DETAIL_SELECT;
}>;

type SelectedPurchaseList = Prisma.PurchaseGetPayload<{
  select: typeof PURCHASE_LIST_SELECT;
}>;

function toPurchaseDetailDto(row: SelectedPurchaseDetail): PurchaseDto {
  return {
    id: row.id,
    shopId: row.shopId,
    supplierId: row.supplierId,
    userId: row.userId,
    referenceNumber: row.referenceNumber,
    purchaseDate: row.purchaseDate,
    totalAmount: Number(row.totalAmount.toFixed(2)),
    status: row.status,
    receivedAt: row.receivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    supplier: row.supplier,
    user: row.user,
    items: row.items.map((item) => ({
      id: item.id,
      purchaseId: item.purchaseId,
      productId: item.productId,
      product: item.product,
      quantity: item.quantity,
      unitCost: Number(item.unitCost.toFixed(2)),
      subtotal: Number(item.subtotal.toFixed(2)),
      inventoryBatch: item.inventoryBatch
        ? {
            id: item.inventoryBatch.id,
            quantityReceived: item.inventoryBatch.quantityReceived,
            remainingQuantity: item.inventoryBatch.remainingQuantity,
            unitCost: Number(item.inventoryBatch.unitCost.toFixed(2)),
            receivedAt: item.inventoryBatch.receivedAt,
          }
        : null,
    })),
  };
}

function toPurchaseListItemDto(row: SelectedPurchaseList): PurchaseListItemDto {
  return {
    id: row.id,
    shopId: row.shopId,
    supplierId: row.supplierId,
    userId: row.userId,
    referenceNumber: row.referenceNumber,
    purchaseDate: row.purchaseDate,
    totalAmount: Number(row.totalAmount.toFixed(2)),
    status: row.status,
    receivedAt: row.receivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    supplier: row.supplier,
    user: row.user,
    _count: row._count,
  };
}

function parseDateInput(value?: string): Date {
  return value ? new Date(value) : new Date();
}

function parseEndDate(value: string): Date {
  // For date-only strings (YYYY-MM-DD), include the full day in UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

function calculatePurchaseTotals(items: PurchaseItemInput[]) {
  const computedItems = items.map((item) => {
    const subtotal = Number((item.quantity * item.unitCost).toFixed(2));
    return {
      productId: item.productId,
      quantity: item.quantity,
      unitCost: item.unitCost.toFixed(2),
      subtotal: subtotal.toFixed(2),
      subtotalNum: subtotal,
    };
  });

  const totalAmount = computedItems
    .reduce((sum, item) => sum + item.subtotalNum, 0)
    .toFixed(2);

  return { computedItems, totalAmount };
}

async function ensureSupplierInShop(
  tx: Prisma.TransactionClient | typeof prisma,
  shopId: string,
  supplierId: string
): Promise<void> {
  const supplier = await tx.supplier.findFirst({
    where: { id: supplierId, shopId },
    select: { id: true, status: true },
  });

  if (!supplier) {
    throw new AppError(404, 'Supplier not found in your shop.');
  }

  if (supplier.status !== SupplierStatus.ACTIVE) {
    throw new AppError(400, 'Inactive supplier cannot be used for purchases.');
  }
}

async function ensureProductsInShop(
  tx: Prisma.TransactionClient | typeof prisma,
  shopId: string,
  items: PurchaseItemInput[]
): Promise<void> {
  const uniqueProductIds = [...new Set(items.map((item) => item.productId))];

  const products = await tx.product.findMany({
    where: {
      id: { in: uniqueProductIds },
      shopId,
    },
    select: { id: true, name: true, status: true },
  });

  if (products.length !== uniqueProductIds.length) {
    throw new AppError(404, 'One or more products were not found in your shop.');
  }

  const inactiveProduct = products.find((p) => p.status !== ProductStatus.ACTIVE);
  if (inactiveProduct) {
    throw new AppError(
      400,
      `Product "${inactiveProduct.name}" is not ACTIVE and cannot be purchased.`
    );
  }
}

async function ensureUniqueReferenceNumber(
  tx: Prisma.TransactionClient | typeof prisma,
  shopId: string,
  referenceNumber: string,
  excludePurchaseId?: string
): Promise<void> {
  const existing = await tx.purchase.findFirst({
    where: {
      shopId,
      referenceNumber: {
        equals: referenceNumber,
        mode: 'insensitive',
      },
      ...(excludePurchaseId ? { NOT: { id: excludePurchaseId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(
      409,
      'A purchase with this reference number already exists in your shop.'
    );
  }
}

export async function createPurchase(
  shopId: string,
  actorUserId: string,
  input: CreatePurchaseInput
): Promise<PurchaseDto> {
  await Promise.all([
    ensureSupplierInShop(prisma, shopId, input.supplierId),
    ensureProductsInShop(prisma, shopId, input.items),
    ensureUniqueReferenceNumber(prisma, shopId, input.referenceNumber),
  ]);

  const { computedItems, totalAmount } = calculatePurchaseTotals(input.items);
  const purchaseDate = parseDateInput(input.purchaseDate);

  const created = await prisma.$transaction(async (tx) => {
    const purchase = await tx.purchase.create({
      data: {
        shopId,
        supplierId: input.supplierId,
        userId: actorUserId,
        referenceNumber: input.referenceNumber,
        purchaseDate,
        totalAmount,
        status: PurchaseStatus.DRAFT,
        items: {
          create: computedItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitCost: item.unitCost,
            subtotal: item.subtotal,
          })),
        },
      },
      select: PURCHASE_DETAIL_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PURCHASE_CREATED',
        entity: 'Purchase',
        entityId: purchase.id,
        description: `Created DRAFT purchase "${purchase.referenceNumber}" with ${purchase.items.length} item(s), total ${totalAmount}.`,
      },
    });

    return purchase;
  });

  return toPurchaseDetailDto(created);
}

export async function listPurchases(
  shopId: string,
  query: ListPurchasesQuery
): Promise<PaginatedPurchasesResult> {
  const where: Prisma.PurchaseWhereInput = {
    shopId,
  };

  if (query.supplierId) {
    where.supplierId = query.supplierId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.referenceNumber = {
      contains: query.search,
      mode: 'insensitive',
    };
  }

  if (query.startDate || query.endDate) {
    where.purchaseDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [rows, total] = await Promise.all([
    prisma.purchase.findMany({
      where,
      select: PURCHASE_LIST_SELECT,
      orderBy: { [query.sortBy]: query.order },
      skip,
      take: query.limit,
    }),
    prisma.purchase.count({ where }),
  ]);

  return {
    purchases: rows.map(toPurchaseListItemDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getPurchaseById(
  shopId: string,
  purchaseId: string
): Promise<PurchaseDto> {
  const purchase = await prisma.purchase.findFirst({
    where: {
      id: purchaseId,
      shopId,
    },
    select: PURCHASE_DETAIL_SELECT,
  });

  if (!purchase) {
    throw new AppError(404, 'Purchase not found.');
  }

  return toPurchaseDetailDto(purchase);
}

export async function updatePurchase(
  shopId: string,
  actorUserId: string,
  purchaseId: string,
  input: UpdatePurchaseInput
): Promise<PurchaseDto> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.purchase.findFirst({
      where: {
        id: purchaseId,
        shopId,
      },
      select: {
        id: true,
        status: true,
        totalAmount: true,
      },
    });

    if (!existing) {
      throw new AppError(404, 'Purchase not found.');
    }

    if (existing.status !== PurchaseStatus.DRAFT) {
      throw new AppError(
        409,
        `Only DRAFT purchases can be updated. Current status is ${existing.status}.`
      );
    }

    if (input.supplierId !== undefined) {
      await ensureSupplierInShop(tx, shopId, input.supplierId);
    }

    if (input.referenceNumber !== undefined) {
      await ensureUniqueReferenceNumber(tx, shopId, input.referenceNumber, purchaseId);
    }

    let nextTotalAmount: string | undefined;
    if (input.items !== undefined) {
      await ensureProductsInShop(tx, shopId, input.items);
      const { computedItems, totalAmount } = calculatePurchaseTotals(input.items);
      nextTotalAmount = totalAmount;

      await tx.purchaseItem.deleteMany({
        where: {
          purchaseId,
          shopId,
        },
      });

      await tx.purchaseItem.createMany({
        data: computedItems.map((item) => ({
          shopId,
          purchaseId,
          productId: item.productId,
          quantity: item.quantity,
          unitCost: item.unitCost,
          subtotal: item.subtotal,
        })),
      });
    }

    const purchase = await tx.purchase.update({
      where: {
        id_shopId: {
          id: purchaseId,
          shopId,
        },
      },
      data: {
        ...(input.supplierId !== undefined ? { supplierId: input.supplierId } : {}),
        ...(input.referenceNumber !== undefined
          ? { referenceNumber: input.referenceNumber }
          : {}),
        ...(input.purchaseDate !== undefined
          ? { purchaseDate: new Date(input.purchaseDate) }
          : {}),
        ...(nextTotalAmount !== undefined ? { totalAmount: nextTotalAmount } : {}),
      },
      select: PURCHASE_DETAIL_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PURCHASE_UPDATED',
        entity: 'Purchase',
        entityId: purchase.id,
        description: `Updated DRAFT purchase "${purchase.referenceNumber ?? purchase.id}".`,
      },
    });

    return purchase;
  });

  return toPurchaseDetailDto(updated);
}

export async function receivePurchase(
  shopId: string,
  actorUserId: string,
  purchaseId: string
): Promise<PurchaseDto> {
  const received = await prisma.$transaction(async (tx) => {
    const receiveTime = new Date();

    // Atomic transition from DRAFT -> RECEIVED prevents concurrent duplicate receiving
    const transition = await tx.purchase.updateMany({
      where: {
        id: purchaseId,
        shopId,
        status: PurchaseStatus.DRAFT,
      },
      data: {
        status: PurchaseStatus.RECEIVED,
        receivedAt: receiveTime,
      },
    });

    if (transition.count === 0) {
      const existing = await tx.purchase.findFirst({
        where: { id: purchaseId, shopId },
        select: { status: true },
      });

      if (!existing) {
        throw new AppError(404, 'Purchase not found.');
      }

      throw new AppError(
        409,
        `Only DRAFT purchases can be received. Current status is ${existing.status}.`
      );
    }

    const purchase = await tx.purchase.findFirst({
      where: {
        id: purchaseId,
        shopId,
      },
      select: {
        id: true,
        referenceNumber: true,
        items: {
          select: {
            id: true,
            productId: true,
            quantity: true,
            unitCost: true,
          },
        },
      },
    });

    if (!purchase || purchase.items.length === 0) {
      throw new AppError(400, 'Cannot receive a purchase with no items.');
    }

    const sortedItems = [...purchase.items].sort((a, b) =>
      a.productId.localeCompare(b.productId)
    );

    for (const item of sortedItems) {
      await tx.inventoryBatch.create({
        data: {
          shopId,
          productId: item.productId,
          purchaseItemId: item.id,
          quantityReceived: item.quantity,
          remainingQuantity: item.quantity,
          unitCost: item.unitCost,
          receivedAt: receiveTime,
        },
      });

      const updatedInventory = await tx.inventory.upsert({
        where: {
          productId_shopId: {
            productId: item.productId,
            shopId,
          },
        },
        create: {
          shopId,
          productId: item.productId,
          quantity: item.quantity,
        },
        update: {
          quantity: {
            increment: item.quantity,
          },
        },
        select: {
          quantity: true,
        },
      });

      await tx.inventoryMovement.create({
        data: {
          shopId,
          productId: item.productId,
          userId: actorUserId,
          movementType: InventoryMovementType.PURCHASE_RECEIVED,
          quantityChange: item.quantity,
          previousQuantity: updatedInventory.quantity - item.quantity,
          newQuantity: updatedInventory.quantity,
          referenceId: purchase.id,
          notes: `Received via purchase ${purchase.referenceNumber ?? purchase.id}`,
          movementDate: receiveTime,
        },
      });
    }

    await syncStockAlertsForProducts(tx, {
      shopId,
      productIds: sortedItems.map((item) => item.productId),
      actorUserId,
      timestamp: receiveTime,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PURCHASE_RECEIVED',
        entity: 'Purchase',
        entityId: purchase.id,
        description: `Received purchase "${purchase.referenceNumber ?? purchase.id}" and created ${purchase.items.length} FIFO inventory batch(es).`,
      },
    });

    return tx.purchase.findFirstOrThrow({
      where: {
        id: purchaseId,
        shopId,
      },
      select: PURCHASE_DETAIL_SELECT,
    });
  });

  return toPurchaseDetailDto(received);
}

export async function cancelPurchase(
  shopId: string,
  actorUserId: string,
  purchaseId: string
): Promise<PurchaseDto> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const transition = await tx.purchase.updateMany({
      where: {
        id: purchaseId,
        shopId,
        status: PurchaseStatus.DRAFT,
      },
      data: {
        status: PurchaseStatus.CANCELLED,
      },
    });

    if (transition.count === 0) {
      const existing = await tx.purchase.findFirst({
        where: { id: purchaseId, shopId },
        select: { status: true },
      });

      if (!existing) {
        throw new AppError(404, 'Purchase not found.');
      }

      throw new AppError(
        409,
        `Only DRAFT purchases can be cancelled. Current status is ${existing.status}.`
      );
    }

    const purchase = await tx.purchase.findFirstOrThrow({
      where: {
        id: purchaseId,
        shopId,
      },
      select: PURCHASE_DETAIL_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PURCHASE_CANCELLED',
        entity: 'Purchase',
        entityId: purchase.id,
        description: `Cancelled DRAFT purchase "${purchase.referenceNumber ?? purchase.id}".`,
      },
    });

    return purchase;
  });

  return toPurchaseDetailDto(cancelled);
}
