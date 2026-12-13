import { prisma } from '../../config/database';
import {
  InventoryMovementType,
  Prisma,
  ProductStatus,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type {
  ListBatchesQuery,
  ListInventoryQuery,
  ListMovementsQuery,
  ListStockAlertQuery,
} from './inventory.validation';

export type StockStatusLabel = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface InventoryListItemDto {
  inventoryId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  category: {
    id: string;
    name: string;
  };
  availableQuantity: number;
  minimumStock: number;
  stockStatus: StockStatusLabel;
  lastUpdatedAt: Date;
}

export interface ProductInventoryDetailDto {
  inventoryId: string | null;
  product: {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    unit: string;
    status: ProductStatus;
    category: {
      id: string;
      name: string;
    };
  };
  currentQuantity: number;
  availableQuantity: number;
  availableBatchQuantity: number;
  minimumStock: number;
  stockStatus: StockStatusLabel;
  updatedAt: Date | null;
}

export interface InventoryBatchDto {
  batchId: string;
  productId: string;
  purchaseId: string;
  purchaseReference: string | null;
  purchaseDate: Date;
  quantityReceived: number;
  remainingQuantity: number;
  unitCost: number;
  receivedAt: Date;
  batchStatus: 'AVAILABLE' | 'EXHAUSTED';
}

export interface InventoryMovementDto {
  id: string;
  product: {
    id: string;
    name: string;
    sku: string;
    unit: string;
  };
  movementType: InventoryMovementType;
  quantityChange: number;
  previousQuantity: number | null;
  newQuantity: number | null;
  referenceId: string | null;
  notes: string | null;
  movementDate: Date;
  user: {
    id: string;
    fullName: string;
    email: string;
    role: string;
  } | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface RawInventoryRow {
  inventoryId: string;
  productId: string;
  productName: string;
  sku: string;
  unit: string;
  categoryId: string;
  categoryName: string;
  availableQuantity: number;
  minimumStock: number;
  lastUpdatedAt: Date;
}

function computeStockStatus(quantity: number, minimumStock: number): StockStatusLabel {
  if (quantity <= 0) {
    return 'OUT_OF_STOCK';
  }
  if (quantity <= minimumStock) {
    return 'LOW_STOCK';
  }
  return 'IN_STOCK';
}

function mapRawInventoryRow(row: RawInventoryRow): InventoryListItemDto {
  const availableQuantity = Number(row.availableQuantity);
  const minimumStock = Number(row.minimumStock);

  return {
    inventoryId: row.inventoryId,
    productId: row.productId,
    productName: row.productName,
    sku: row.sku,
    unit: row.unit,
    category: {
      id: row.categoryId,
      name: row.categoryName,
    },
    availableQuantity,
    minimumStock,
    stockStatus: computeStockStatus(availableQuantity, minimumStock),
    lastUpdatedAt: row.lastUpdatedAt,
  };
}

function parseEndDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

async function queryInventoryWithSql(
  whereSql: Prisma.Sql,
  orderBySql: Prisma.Sql,
  page: number,
  limit: number
): Promise<{ items: InventoryListItemDto[]; pagination: PaginationMeta }> {
  const skip = (page - 1) * limit;

  const countRows = await prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
    SELECT COUNT(*)::bigint AS total
    FROM inventories i
    INNER JOIN products p ON p.id = i."productId" AND p."shopId" = i."shopId"
    INNER JOIN categories c ON c.id = p."categoryId" AND c."shopId" = p."shopId"
    WHERE ${whereSql}
  `);

  const total = Number(countRows[0]?.total ?? 0n);

  const rows = await prisma.$queryRaw<RawInventoryRow[]>(Prisma.sql`
    SELECT
      i.id AS "inventoryId",
      p.id AS "productId",
      p.name AS "productName",
      p.sku AS "sku",
      p.unit AS "unit",
      c.id AS "categoryId",
      c.name AS "categoryName",
      i.quantity AS "availableQuantity",
      p."minimumStock" AS "minimumStock",
      i."updatedAt" AS "lastUpdatedAt"
    FROM inventories i
    INNER JOIN products p ON p.id = i."productId" AND p."shopId" = i."shopId"
    INNER JOIN categories c ON c.id = p."categoryId" AND c."shopId" = p."shopId"
    WHERE ${whereSql}
    ORDER BY ${orderBySql}
    LIMIT ${limit} OFFSET ${skip}
  `);

  return {
    items: rows.map(mapRawInventoryRow),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function listInventory(
  shopId: string,
  query: ListInventoryQuery
): Promise<{ items: InventoryListItemDto[]; pagination: PaginationMeta }> {
  const conditions: Prisma.Sql[] = [Prisma.sql`i."shopId" = ${shopId}::uuid`];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.sku ILIKE ${pattern})`);
  }

  if (query.categoryId) {
    conditions.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
  }

  if (query.stockStatus === 'OUT_OF_STOCK') {
    conditions.push(Prisma.sql`i.quantity <= 0`);
  } else if (query.stockStatus === 'LOW_STOCK') {
    conditions.push(Prisma.sql`(i.quantity > 0 AND i.quantity <= p."minimumStock")`);
  } else if (query.stockStatus === 'IN_STOCK') {
    conditions.push(Prisma.sql`i.quantity > p."minimumStock"`);
  }

  const whereSql = Prisma.join(conditions, ' AND ');
  const directionSql = query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;

  let orderBySql: Prisma.Sql;
  if (query.sortBy === 'quantity') {
    orderBySql = Prisma.sql`i.quantity ${directionSql}, p.name ASC`;
  } else if (query.sortBy === 'updatedAt') {
    orderBySql = Prisma.sql`i."updatedAt" ${directionSql}, p.name ASC`;
  } else {
    orderBySql = Prisma.sql`p.name ${directionSql}, i.id ASC`;
  }

  return queryInventoryWithSql(whereSql, orderBySql, query.page, query.limit);
}

export async function getProductInventory(
  shopId: string,
  productId: string
): Promise<ProductInventoryDetailDto> {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: {
      id: true,
      name: true,
      sku: true,
      barcode: true,
      unit: true,
      minimumStock: true,
      status: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
      inventory: {
        select: {
          id: true,
          quantity: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!product) {
    throw new AppError(404, 'Product not found.');
  }

  const batchAgg = await prisma.inventoryBatch.aggregate({
    where: {
      shopId,
      productId,
      remainingQuantity: { gt: 0 },
    },
    _sum: {
      remainingQuantity: true,
    },
  });

  const currentQuantity = product.inventory?.quantity ?? 0;
  const availableBatchQuantity = batchAgg._sum.remainingQuantity ?? 0;

  return {
    inventoryId: product.inventory?.id ?? null,
    product: {
      id: product.id,
      name: product.name,
      sku: product.sku,
      barcode: product.barcode,
      unit: product.unit,
      status: product.status,
      category: product.category,
    },
    currentQuantity,
    availableQuantity: currentQuantity,
    availableBatchQuantity,
    minimumStock: product.minimumStock,
    stockStatus: computeStockStatus(currentQuantity, product.minimumStock),
    updatedAt: product.inventory?.updatedAt ?? null,
  };
}

export async function getProductBatches(
  shopId: string,
  productId: string,
  query: ListBatchesQuery
): Promise<{ batches: InventoryBatchDto[]; pagination: PaginationMeta }> {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: { id: true },
  });

  if (!product) {
    throw new AppError(404, 'Product not found.');
  }

  const where: Prisma.InventoryBatchWhereInput = {
    shopId,
    productId,
  };

  if (query.status === 'EXHAUSTED') {
    where.remainingQuantity = 0;
  } else if (
    query.status === 'ALL' ||
    (!query.status && query.includeExhausted === 'true')
  ) {
    // Return both available and exhausted batches
  } else {
    where.remainingQuantity = { gt: 0 };
  }

  const skip = (query.page - 1) * query.limit;

  const total = await prisma.inventoryBatch.count({ where });
  const rows = await prisma.inventoryBatch.findMany({
    where,
    select: {
      id: true,
      productId: true,
      quantityReceived: true,
      remainingQuantity: true,
      unitCost: true,
      receivedAt: true,
      purchaseItem: {
        select: {
          purchase: {
            select: {
              id: true,
              referenceNumber: true,
              purchaseDate: true,
            },
          },
        },
      },
    },
    orderBy: [{ receivedAt: query.order }, { id: query.order }],
    skip,
    take: query.limit,
  });

  return {
    batches: rows.map((row) => ({
      batchId: row.id,
      productId: row.productId,
      purchaseId: row.purchaseItem.purchase.id,
      purchaseReference: row.purchaseItem.purchase.referenceNumber,
      purchaseDate: row.purchaseItem.purchase.purchaseDate,
      quantityReceived: row.quantityReceived,
      remainingQuantity: row.remainingQuantity,
      unitCost: Number(row.unitCost.toFixed(2)),
      receivedAt: row.receivedAt,
      batchStatus: row.remainingQuantity > 0 ? 'AVAILABLE' : 'EXHAUSTED',
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getLowStockProducts(
  shopId: string,
  query: ListStockAlertQuery
): Promise<{ items: InventoryListItemDto[]; pagination: PaginationMeta }> {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`i."shopId" = ${shopId}::uuid`,
    Prisma.sql`i.quantity <= p."minimumStock"`,
  ];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.sku ILIKE ${pattern})`);
  }

  return queryInventoryWithSql(
    Prisma.join(conditions, ' AND '),
    Prisma.sql`i.quantity ASC, p.name ASC`,
    query.page,
    query.limit
  );
}

export async function getOutOfStockProducts(
  shopId: string,
  query: ListStockAlertQuery
): Promise<{ items: InventoryListItemDto[]; pagination: PaginationMeta }> {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`i."shopId" = ${shopId}::uuid`,
    Prisma.sql`i.quantity = 0`,
  ];

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.sku ILIKE ${pattern})`);
  }

  return queryInventoryWithSql(
    Prisma.join(conditions, ' AND '),
    Prisma.sql`p.name ASC, i.id ASC`,
    query.page,
    query.limit
  );
}

export async function listInventoryMovements(
  shopId: string,
  query: ListMovementsQuery
): Promise<{ movements: InventoryMovementDto[]; pagination: PaginationMeta }> {
  const where: Prisma.InventoryMovementWhereInput = {
    shopId,
  };

  if (query.productId) {
    const product = await prisma.product.findFirst({
      where: { id: query.productId, shopId },
      select: { id: true },
    });
    if (!product) {
      throw new AppError(404, 'Product not found.');
    }
    where.productId = query.productId;
  }

  if (query.movementType) {
    where.movementType = query.movementType;
  }

  if (query.startDate || query.endDate) {
    where.movementDate = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const total = await prisma.inventoryMovement.count({ where });
  const rows = await prisma.inventoryMovement.findMany({
    where,
    select: {
      id: true,
      movementType: true,
      quantityChange: true,
      previousQuantity: true,
      newQuantity: true,
      referenceId: true,
      notes: true,
      movementDate: true,
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
          unit: true,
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
    },
    orderBy: [{ movementDate: query.order }, { createdAt: query.order }],
    skip,
    take: query.limit,
  });

  return {
    movements: rows,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}
