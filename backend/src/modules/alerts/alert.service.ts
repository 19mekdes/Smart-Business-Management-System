import { prisma } from '../../config/database';
import {
  AlertStatus,
  AlertType,
  Prisma,
  ProductStatus,
  UserRole,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type { JwtUserPayload } from '../auth/auth.types';
import type {
  ListAlertsQuery,
  ListStockConditionQuery,
} from './alert.validation';

export interface StockAlertDto {
  id: string;
  shopId: string;
  productId: string;
  alertType: AlertType;
  status: AlertStatus;
  message: string;
  quantityAtAlert: number;
  minimumStockAtAlert: number;
  currentQuantity: number;
  minimumStock: number;
  acknowledgedAt: Date | null;
  resolvedAt: Date | null;
  createdAt: Date;
  product: {
    id: string;
    name: string;
    sku: string;
    unit: string;
    minimumStock: number;
    status: ProductStatus;
    category: {
      id: string;
      name: string;
    };
  };
  acknowledgedBy: {
    id: string;
    fullName: string;
    email: string;
    role: UserRole;
  } | null;
}

export interface StockAlertSummaryDto {
  activeCount: number;
  acknowledgedCount: number;
  openCount: number;
  resolvedCount: number;
  totalAlertsCount: number;
  openLowStockAlerts: number;
  openOutOfStockAlerts: number;
  lowStockProductsCount: number;
  outOfStockProductsCount: number;
}

export interface StockAlertProductItemDto {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  status: ProductStatus;
  category: {
    id: string;
    name: string;
  };
  currentQuantity: number;
  minimumStock: number;
  updatedAt: Date;
  activeAlert: {
    id: string;
    alertType: AlertType;
    status: AlertStatus;
    message: string;
    createdAt: Date;
    acknowledgedAt: Date | null;
  } | null;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STOCK_ALERT_SELECT = {
  id: true,
  shopId: true,
  productId: true,
  alertType: true,
  status: true,
  message: true,
  quantityAtAlert: true,
  minimumStockAtAlert: true,
  acknowledgedAt: true,
  resolvedAt: true,
  createdAt: true,
  product: {
    select: {
      id: true,
      name: true,
      sku: true,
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
          quantity: true,
        },
      },
    },
  },
  acknowledgedBy: {
    select: {
      id: true,
      fullName: true,
      email: true,
      role: true,
    },
  },
} as const;

type SelectedStockAlert = Prisma.StockAlertGetPayload<{
  select: typeof STOCK_ALERT_SELECT;
}>;

function toStockAlertDto(row: SelectedStockAlert): StockAlertDto {
  return {
    id: row.id,
    shopId: row.shopId,
    productId: row.productId,
    alertType: row.alertType,
    status: row.status,
    message: row.message,
    quantityAtAlert: row.quantityAtAlert,
    minimumStockAtAlert: row.minimumStockAtAlert,
    currentQuantity: row.product.inventory?.quantity ?? 0,
    minimumStock: row.product.minimumStock,
    acknowledgedAt: row.acknowledgedAt,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    product: {
      id: row.product.id,
      name: row.product.name,
      sku: row.product.sku,
      unit: row.product.unit,
      minimumStock: row.product.minimumStock,
      status: row.product.status,
      category: row.product.category,
    },
    acknowledgedBy: row.acknowledgedBy,
  };
}

function parseEndDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T23:59:59.999Z`);
  }
  return new Date(value);
}

function buildAlertMessage(
  alertType: AlertType,
  productName: string,
  sku: string,
  quantity: number,
  minimumStock: number
): string {
  if (alertType === AlertType.OUT_OF_STOCK) {
    return `Product "${productName}" (SKU: ${sku}) is out of stock (quantity: ${quantity}, minimum threshold: ${minimumStock}).`;
  }
  return `Product "${productName}" (SKU: ${sku}) is low on stock (quantity: ${quantity}, minimum threshold: ${minimumStock}).`;
}

/**
 * Atomically evaluates post-mutation inventory quantities for the given products
 * inside the caller's Prisma transaction, creating/resolving StockAlert rows and
 * writing AuditLog entries while preserving resolved history and preventing duplicate open alerts.
 */
export async function syncStockAlertsForProducts(
  tx: Prisma.TransactionClient,
  params: {
    shopId: string;
    productIds: string[];
    actorUserId: string;
    timestamp?: Date;
  }
): Promise<void> {
  const uniqueProductIds = [...new Set(params.productIds)].sort();
  if (uniqueProductIds.length === 0) {
    return;
  }

  const now = params.timestamp ?? new Date();
  const { shopId, actorUserId } = params;

  const products = await tx.product.findMany({
    where: {
      shopId,
      id: { in: uniqueProductIds },
    },
    select: {
      id: true,
      name: true,
      sku: true,
      minimumStock: true,
      inventory: {
        select: {
          quantity: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  if (products.length === 0) {
    return;
  }

  // Lock any existing open alerts for these products in deterministic order
  const openAlerts = await tx.$queryRaw<
    Array<{
      id: string;
      productId: string;
      alertType: AlertType;
      status: AlertStatus;
    }>
  >(Prisma.sql`
    SELECT id, "productId", "alertType", status
    FROM stock_alerts
    WHERE "shopId" = ${shopId}::uuid
      AND "productId" = ANY(${uniqueProductIds}::uuid[])
      AND status IN ('ACTIVE', 'ACKNOWLEDGED')
    ORDER BY id ASC
    FOR UPDATE
  `);

  const openByProduct = new Map<
    string,
    Array<{ id: string; productId: string; alertType: AlertType; status: AlertStatus }>
  >();
  for (const alert of openAlerts) {
    const list = openByProduct.get(alert.productId) ?? [];
    list.push(alert);
    openByProduct.set(alert.productId, list);
  }

  for (const product of products) {
    // Only evaluate alerts for products that have an authoritative Inventory record
    if (!product.inventory) {
      continue;
    }

    const currentQty = product.inventory.quantity;
    let desiredAlertType: AlertType | null = null;
    if (currentQty <= 0) {
      desiredAlertType = AlertType.OUT_OF_STOCK;
    } else if (currentQty <= product.minimumStock) {
      desiredAlertType = AlertType.LOW_STOCK;
    }

    const existingOpen = openByProduct.get(product.id) ?? [];
    let hasMatchingOpen = false;

    for (const openAlert of existingOpen) {
      if (openAlert.alertType === desiredAlertType && !hasMatchingOpen) {
        // Condition still holds: preserve ACTIVE/ACKNOWLEDGED status without duplication
        hasMatchingOpen = true;
        continue;
      }

      // Condition changed or replenished: mark previous alert as RESOLVED
      await tx.stockAlert.updateMany({
        where: {
          id: openAlert.id,
          shopId,
          status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
        },
        data: {
          status: AlertStatus.RESOLVED,
          resolvedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          shopId,
          userId: actorUserId,
          action: 'STOCK_ALERT_RESOLVED',
          entity: 'StockAlert',
          entityId: openAlert.id,
          description: `Resolved ${openAlert.alertType} alert for product "${product.name}" (SKU: ${product.sku}) at quantity ${currentQty} (minimum: ${product.minimumStock}).`,
        },
      });
    }

    if (desiredAlertType !== null && !hasMatchingOpen) {
      const message = buildAlertMessage(
        desiredAlertType,
        product.name,
        product.sku,
        currentQty,
        product.minimumStock
      );

      const createdAlert = await tx.stockAlert.create({
        data: {
          shopId,
          productId: product.id,
          alertType: desiredAlertType,
          message,
          quantityAtAlert: currentQty,
          minimumStockAtAlert: product.minimumStock,
          status: AlertStatus.ACTIVE,
          createdAt: now,
        },
        select: { id: true },
      });

      await tx.auditLog.create({
        data: {
          shopId,
          userId: actorUserId,
          action: 'STOCK_ALERT_CREATED',
          entity: 'StockAlert',
          entityId: createdAlert.id,
          description: `Created ${desiredAlertType} alert for product "${product.name}" (SKU: ${product.sku}) at quantity ${currentQty} (minimum: ${product.minimumStock}).`,
        },
      });
    }
  }
}

export async function listAlerts(
  shopId: string,
  query: ListAlertsQuery
): Promise<{ alerts: StockAlertDto[]; pagination: PaginationMeta }> {
  const where: Prisma.StockAlertWhereInput = {
    shopId,
  };

  if (query.alertType) {
    where.alertType = query.alertType;
  }

  if (query.status) {
    where.status = query.status;
  }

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

  if (query.search) {
    where.OR = [
      { message: { contains: query.search, mode: 'insensitive' } },
      { product: { name: { contains: query.search, mode: 'insensitive' } } },
      { product: { sku: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  if (query.startDate || query.endDate) {
    where.createdAt = {
      ...(query.startDate ? { gte: new Date(query.startDate) } : {}),
      ...(query.endDate ? { lte: parseEndDate(query.endDate) } : {}),
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [total, rows] = await Promise.all([
    prisma.stockAlert.count({ where }),
    prisma.stockAlert.findMany({
      where,
      select: STOCK_ALERT_SELECT,
      orderBy: [{ [query.sortBy]: query.order }, { id: query.order }],
      skip,
      take: query.limit,
    }),
  ]);

  return {
    alerts: rows.map(toStockAlertDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getAlertById(
  shopId: string,
  alertId: string
): Promise<StockAlertDto> {
  const alert = await prisma.stockAlert.findFirst({
    where: {
      id: alertId,
      shopId,
    },
    select: STOCK_ALERT_SELECT,
  });

  if (!alert) {
    throw new AppError(404, 'Stock alert not found.');
  }

  return toStockAlertDto(alert);
}

export async function getAlertSummary(shopId: string): Promise<StockAlertSummaryDto> {
  const [
    groupedStatus,
    openLowStockAlerts,
    openOutOfStockAlerts,
    conditionCounts,
  ] = await Promise.all([
    prisma.stockAlert.groupBy({
      by: ['status'],
      where: { shopId },
      _count: { id: true },
    }),
    prisma.stockAlert.count({
      where: {
        shopId,
        alertType: AlertType.LOW_STOCK,
        status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
      },
    }),
    prisma.stockAlert.count({
      where: {
        shopId,
        alertType: AlertType.OUT_OF_STOCK,
        status: { in: [AlertStatus.ACTIVE, AlertStatus.ACKNOWLEDGED] },
      },
    }),
    prisma.$queryRaw<
      Array<{ lowStockCount: number; outOfStockCount: number }>
    >(Prisma.sql`
      SELECT
        COUNT(*) FILTER (WHERE i.quantity > 0 AND i.quantity <= p."minimumStock")::int AS "lowStockCount",
        COUNT(*) FILTER (WHERE i.quantity <= 0)::int AS "outOfStockCount"
      FROM inventories i
      INNER JOIN products p ON p.id = i."productId" AND p."shopId" = i."shopId"
      WHERE i."shopId" = ${shopId}::uuid
    `),
  ]);

  const countsByStatus = new Map<AlertStatus, number>();
  for (const row of groupedStatus) {
    countsByStatus.set(row.status, row._count.id);
  }

  const activeCount = countsByStatus.get(AlertStatus.ACTIVE) ?? 0;
  const acknowledgedCount = countsByStatus.get(AlertStatus.ACKNOWLEDGED) ?? 0;
  const resolvedCount = countsByStatus.get(AlertStatus.RESOLVED) ?? 0;

  return {
    activeCount,
    acknowledgedCount,
    openCount: activeCount + acknowledgedCount,
    resolvedCount,
    totalAlertsCount: activeCount + acknowledgedCount + resolvedCount,
    openLowStockAlerts,
    openOutOfStockAlerts,
    lowStockProductsCount: conditionCounts[0]?.lowStockCount ?? 0,
    outOfStockProductsCount: conditionCounts[0]?.outOfStockCount ?? 0,
  };
}

export async function acknowledgeAlert(
  authUser: JwtUserPayload,
  alertId: string
): Promise<StockAlertDto> {
  const shopId = authUser.shopId;
  const actorUserId = authUser.userId;

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.stockAlert.findFirst({
      where: {
        id: alertId,
        shopId,
      },
      select: {
        id: true,
        alertType: true,
        status: true,
        product: {
          select: {
            name: true,
            sku: true,
          },
        },
      },
    });

    if (!existing) {
      throw new AppError(404, 'Stock alert not found.');
    }

    if (existing.status === AlertStatus.RESOLVED) {
      throw new AppError(409, 'Resolved stock alerts cannot be acknowledged.');
    }

    if (existing.status === AlertStatus.ACKNOWLEDGED) {
      throw new AppError(409, 'Stock alert has already been acknowledged.');
    }

    const now = new Date();
    const transition = await tx.stockAlert.updateMany({
      where: {
        id: alertId,
        shopId,
        status: AlertStatus.ACTIVE,
      },
      data: {
        status: AlertStatus.ACKNOWLEDGED,
        acknowledgedAt: now,
        acknowledgedById: actorUserId,
      },
    });

    if (transition.count === 0) {
      throw new AppError(
        409,
        'Stock alert status changed concurrently and could not be acknowledged.'
      );
    }

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'STOCK_ALERT_ACKNOWLEDGED',
        entity: 'StockAlert',
        entityId: alertId,
        description: `Acknowledged ${existing.alertType} alert for product "${existing.product.name}" (SKU: ${existing.product.sku}).`,
      },
    });

    return tx.stockAlert.findFirstOrThrow({
      where: {
        id: alertId,
        shopId,
      },
      select: STOCK_ALERT_SELECT,
    });
  });

  return toStockAlertDto(updated);
}

async function listConditionProducts(
  shopId: string,
  conditionType: AlertType,
  query: ListStockConditionQuery
): Promise<{ items: StockAlertProductItemDto[]; pagination: PaginationMeta }> {
  const conditions: Prisma.Sql[] = [Prisma.sql`i."shopId" = ${shopId}::uuid`];

  if (conditionType === AlertType.LOW_STOCK) {
    conditions.push(Prisma.sql`i.quantity > 0 AND i.quantity <= p."minimumStock"`);
  } else {
    conditions.push(Prisma.sql`i.quantity <= 0`);
  }

  if (query.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: query.categoryId, shopId },
      select: { id: true },
    });
    if (!category) {
      throw new AppError(404, 'Category not found.');
    }
    conditions.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
  }

  if (query.search) {
    const pattern = `%${query.search}%`;
    conditions.push(Prisma.sql`(p.name ILIKE ${pattern} OR p.sku ILIKE ${pattern})`);
  }

  const whereSql = Prisma.join(conditions, ' AND ');
  const dirSql = query.order === 'desc' ? Prisma.sql`DESC` : Prisma.sql`ASC`;
  let orderSql: Prisma.Sql;
  if (query.sortBy === 'quantity') {
    orderSql = Prisma.sql`i.quantity ${dirSql}, p.name ASC`;
  } else if (query.sortBy === 'minimumStock') {
    orderSql = Prisma.sql`p."minimumStock" ${dirSql}, p.name ASC`;
  } else {
    orderSql = Prisma.sql`p.name ${dirSql}, p.id ASC`;
  }

  const skip = (query.page - 1) * query.limit;

  const [countRows, rows] = await Promise.all([
    prisma.$queryRaw<Array<{ total: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS total
      FROM inventories i
      INNER JOIN products p ON p.id = i."productId" AND p."shopId" = i."shopId"
      WHERE ${whereSql}
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        name: string;
        sku: string;
        unit: string;
        status: ProductStatus;
        categoryId: string;
        categoryName: string;
        currentQuantity: number;
        minimumStock: number;
        updatedAt: Date;
        alertId: string | null;
        alertType: AlertType | null;
        alertStatus: AlertStatus | null;
        alertMessage: string | null;
        alertCreatedAt: Date | null;
        alertAcknowledgedAt: Date | null;
      }>
    >(Prisma.sql`
      SELECT
        p.id AS "productId",
        p.name,
        p.sku,
        p.unit,
        p.status,
        c.id AS "categoryId",
        c.name AS "categoryName",
        i.quantity::int AS "currentQuantity",
        p."minimumStock"::int AS "minimumStock",
        i."updatedAt",
        sa.id AS "alertId",
        sa."alertType" AS "alertType",
        sa.status AS "alertStatus",
        sa.message AS "alertMessage",
        sa."createdAt" AS "alertCreatedAt",
        sa."acknowledgedAt" AS "alertAcknowledgedAt"
      FROM inventories i
      INNER JOIN products p ON p.id = i."productId" AND p."shopId" = i."shopId"
      INNER JOIN categories c ON c.id = p."categoryId" AND c."shopId" = p."shopId"
      LEFT JOIN stock_alerts sa
        ON sa."shopId" = p."shopId"
        AND sa."productId" = p.id
        AND sa."alertType"::text = ${conditionType}
        AND sa.status IN ('ACTIVE', 'ACKNOWLEDGED')
      WHERE ${whereSql}
      ORDER BY ${orderSql}
      OFFSET ${skip}
      LIMIT ${query.limit}
    `),
  ]);

  const total = countRows[0]?.total ?? 0;

  return {
    items: rows.map((row) => ({
      productId: row.productId,
      name: row.name,
      sku: row.sku,
      unit: row.unit,
      status: row.status,
      category: {
        id: row.categoryId,
        name: row.categoryName,
      },
      currentQuantity: row.currentQuantity,
      minimumStock: row.minimumStock,
      updatedAt: row.updatedAt,
      activeAlert: row.alertId
        ? {
            id: row.alertId,
            alertType: row.alertType!,
            status: row.alertStatus!,
            message: row.alertMessage!,
            createdAt: row.alertCreatedAt!,
            acknowledgedAt: row.alertAcknowledgedAt,
          }
        : null,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function listLowStockProducts(
  shopId: string,
  query: ListStockConditionQuery
): Promise<{ items: StockAlertProductItemDto[]; pagination: PaginationMeta }> {
  return listConditionProducts(shopId, AlertType.LOW_STOCK, query);
}

export async function listOutOfStockProducts(
  shopId: string,
  query: ListStockConditionQuery
): Promise<{ items: StockAlertProductItemDto[]; pagination: PaginationMeta }> {
  return listConditionProducts(shopId, AlertType.OUT_OF_STOCK, query);
}
