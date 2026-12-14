import { prisma } from '../../config/database';
import {
  AlertStatus,
  AlertType,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PurchaseStatus,
  ReturnDisposition,
  ReturnStatus,
  SalePaymentStatus,
  SaleStatus,
} from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type {
  DashboardReportQuery,
  InventoryReportQuery,
  PaymentReportQuery,
  ProfitLossReportQuery,
  PurchaseReportQuery,
  ReturnsReportQuery,
  SalesReportQuery,
  StockAlertReportQuery,
} from './report.validation';

interface DateRangeBounds {
  startInclusive?: Date;
  endExclusive?: Date;
}

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function dec(value: Prisma.Decimal | string | number | null | undefined): Prisma.Decimal {
  return new Prisma.Decimal(value ?? 0);
}

function toMoney(value: Prisma.Decimal | string | number | null | undefined): number {
  return Number(dec(value).toFixed(2));
}

function parseStartDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  return new Date(value);
}

function parseEndDateExclusive(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date;
  }
  return new Date(Date.parse(value) + 1);
}

function buildDateRange(startDate?: string, endDate?: string): DateRangeBounds {
  return {
    startInclusive: startDate ? parseStartDate(startDate) : undefined,
    endExclusive: endDate ? parseEndDateExclusive(endDate) : undefined,
  };
}

function buildPrismaDateFilter(bounds: DateRangeBounds): Prisma.DateTimeFilter | undefined {
  if (!bounds.startInclusive && !bounds.endExclusive) {
    return undefined;
  }
  return {
    ...(bounds.startInclusive ? { gte: bounds.startInclusive } : {}),
    ...(bounds.endExclusive ? { lt: bounds.endExclusive } : {}),
  };
}

function pushSqlDateConditions(
  conditions: Prisma.Sql[],
  columnSql: Prisma.Sql,
  bounds: DateRangeBounds
): void {
  if (bounds.startInclusive) {
    conditions.push(Prisma.sql`${columnSql} >= ${bounds.startInclusive}`);
  }
  if (bounds.endExclusive) {
    conditions.push(Prisma.sql`${columnSql} < ${bounds.endExclusive}`);
  }
}

function buildPagination(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

async function verifyOptionalFilterOwnership(
  shopId: string,
  filters: {
    productId?: string;
    categoryId?: string;
    supplierId?: string;
    userId?: string;
  }
): Promise<void> {
  const checks: Array<Promise<void>> = [];

  if (filters.productId) {
    const id = filters.productId;
    checks.push(
      prisma.product
        .findFirst({ where: { id, shopId }, select: { id: true } })
        .then((row) => {
          if (!row) throw new AppError(404, 'Product not found.');
        })
    );
  }

  if (filters.categoryId) {
    const id = filters.categoryId;
    checks.push(
      prisma.category
        .findFirst({ where: { id, shopId }, select: { id: true } })
        .then((row) => {
          if (!row) throw new AppError(404, 'Category not found.');
        })
    );
  }

  if (filters.supplierId) {
    const id = filters.supplierId;
    checks.push(
      prisma.supplier
        .findFirst({ where: { id, shopId }, select: { id: true } })
        .then((row) => {
          if (!row) throw new AppError(404, 'Supplier not found.');
        })
    );
  }

  if (filters.userId) {
    const id = filters.userId;
    checks.push(
      prisma.user
        .findFirst({ where: { id, shopId }, select: { id: true } })
        .then((row) => {
          if (!row) throw new AppError(404, 'Employee not found.');
        })
    );
  }

  if (checks.length > 0) {
    await Promise.all(checks);
  }
}

async function computeShopCustomerBalances(shopId: string): Promise<{
  outstandingCustomerBalances: Prisma.Decimal;
  fullyPaidSalesCount: number;
  partiallyPaidSalesCount: number;
  unpaidSalesCount: number;
}> {
  const rows = await prisma.$queryRaw<
    Array<{
      outstandingTotal: string;
      fullyPaidCount: number;
      partiallyPaidCount: number;
      unpaidCount: number;
    }>
  >(Prisma.sql`
    WITH completed_pay AS (
      SELECT "saleId", COALESCE(SUM(amount), 0) AS paid
      FROM payments
      WHERE "shopId" = ${shopId}::uuid AND status = 'COMPLETED'
      GROUP BY "saleId"
    ),
    refunded_pay AS (
      SELECT "saleId", COALESCE(SUM(amount), 0) AS refunded
      FROM payments
      WHERE "shopId" = ${shopId}::uuid AND status = 'REFUNDED'
      GROUP BY "saleId"
    ),
    valid_returns AS (
      SELECT "saleId", COALESCE(SUM("totalReturnAmount"), 0) AS returned
      FROM returns
      WHERE "shopId" = ${shopId}::uuid AND status != 'REJECTED'
      GROUP BY "saleId"
    )
    SELECT
      COALESCE(SUM(
        CASE
          WHEN s.status IN ('CANCELLED', 'REFUNDED') THEN 0
          ELSE GREATEST(
            0,
            (s."totalAmount" - COALESCE(vr.returned, 0))
            - (COALESCE(cp.paid, 0) - COALESCE(rp.refunded, 0))
          )
        END
      ), 0)::numeric(14,2)::text AS "outstandingTotal",
      COUNT(*) FILTER (WHERE s.status != 'CANCELLED' AND s."paymentStatus" = 'PAID')::int AS "fullyPaidCount",
      COUNT(*) FILTER (WHERE s.status != 'CANCELLED' AND s."paymentStatus" = 'PARTIALLY_PAID')::int AS "partiallyPaidCount",
      COUNT(*) FILTER (WHERE s.status != 'CANCELLED' AND s."paymentStatus" = 'UNPAID')::int AS "unpaidCount"
    FROM sales s
    LEFT JOIN completed_pay cp ON cp."saleId" = s.id
    LEFT JOIN refunded_pay rp ON rp."saleId" = s.id
    LEFT JOIN valid_returns vr ON vr."saleId" = s.id
    WHERE s."shopId" = ${shopId}::uuid
  `);

  const row = rows[0];
  return {
    outstandingCustomerBalances: dec(row?.outstandingTotal),
    fullyPaidSalesCount: row?.fullyPaidCount ?? 0,
    partiallyPaidSalesCount: row?.partiallyPaidCount ?? 0,
    unpaidSalesCount: row?.unpaidCount ?? 0,
  };
}

interface PeriodSnapshotMetrics {
  salesCount: number;
  cancelledSalesCount: number;
  salesRevenue: Prisma.Decimal;
  cogs: Prisma.Decimal;
  grossProfit: Prisma.Decimal;
  completedPaymentsReceived: Prisma.Decimal;
  refundsIssued: Prisma.Decimal;
  receivedPurchaseCount: number;
  receivedPurchaseAmount: Prisma.Decimal;
  returnCount: number;
  returnAmount: Prisma.Decimal;
  restockedReturnFifoCost: Prisma.Decimal;
  damagedReturnFifoCost: Prisma.Decimal;
}

async function computePeriodSnapshot(
  shopId: string,
  bounds: DateRangeBounds
): Promise<PeriodSnapshotMetrics> {
  const saleConditions: Prisma.Sql[] = [Prisma.sql`s."shopId" = ${shopId}::uuid`];
  pushSqlDateConditions(saleConditions, Prisma.sql`s."saleDate"`, bounds);
  const saleWhereSql = Prisma.join(saleConditions, ' AND ');

  const payConditions: Prisma.Sql[] = [Prisma.sql`p."shopId" = ${shopId}::uuid`];
  pushSqlDateConditions(payConditions, Prisma.sql`p."paymentDate"`, bounds);
  const payWhereSql = Prisma.join(payConditions, ' AND ');

  const purConditions: Prisma.Sql[] = [
    Prisma.sql`pu."shopId" = ${shopId}::uuid`,
    Prisma.sql`pu.status = 'RECEIVED'`,
  ];
  pushSqlDateConditions(purConditions, Prisma.sql`COALESCE(pu."receivedAt", pu."purchaseDate")`, bounds);
  const purWhereSql = Prisma.join(purConditions, ' AND ');

  const retConditions: Prisma.Sql[] = [
    Prisma.sql`r."shopId" = ${shopId}::uuid`,
    Prisma.sql`r.status != 'REJECTED'`,
  ];
  pushSqlDateConditions(retConditions, Prisma.sql`r."returnDate"`, bounds);
  const retWhereSql = Prisma.join(retConditions, ' AND ');

  const [saleAgg, cogsAgg, payAgg, purAgg, retAgg, retAllocAgg] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        eligibleCount: number;
        cancelledCount: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*) FILTER (WHERE s.status != 'CANCELLED')::int AS "eligibleCount",
        COUNT(*) FILTER (WHERE s.status = 'CANCELLED')::int AS "cancelledCount",
        COALESCE(SUM(CASE WHEN s.status != 'CANCELLED' THEN s."totalAmount" ELSE 0 END), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      WHERE ${saleWhereSql}
    `),
    prisma.$queryRaw<Array<{ totalCogs: string }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(bc."quantityConsumed" * bc."unitCost"), 0)::numeric(14,2)::text AS "totalCogs"
      FROM batch_consumptions bc
      INNER JOIN sale_items si ON si.id = bc."saleItemId" AND si."shopId" = bc."shopId"
      INNER JOIN sales s ON s.id = si."saleId" AND s."shopId" = si."shopId"
      WHERE ${saleWhereSql}
        AND s.status != 'CANCELLED'
    `),
    prisma.$queryRaw<
      Array<{ completedPaid: string; refundedPaid: string }>
    >(Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "completedPaid",
        COALESCE(SUM(CASE WHEN p.status = 'REFUNDED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "refundedPaid"
      FROM payments p
      WHERE ${payWhereSql}
    `),
    prisma.$queryRaw<
      Array<{ purchaseCount: number; purchaseAmount: string }>
    >(Prisma.sql`
      SELECT
        COUNT(*)::int AS "purchaseCount",
        COALESCE(SUM(pu."totalAmount"), 0)::numeric(14,2)::text AS "purchaseAmount"
      FROM purchases pu
      WHERE ${purWhereSql}
    `),
    prisma.$queryRaw<
      Array<{ returnCount: number; totalReturnAmount: string }>
    >(Prisma.sql`
      SELECT
        COUNT(*)::int AS "returnCount",
        COALESCE(SUM(r."totalReturnAmount"), 0)::numeric(14,2)::text AS "totalReturnAmount"
      FROM returns r
      WHERE ${retWhereSql}
    `),
    prisma.$queryRaw<
      Array<{ restockedFifoCost: string; damagedFifoCost: string }>
    >(Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN rba.disposition = 'RESTOCK' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "restockedFifoCost",
        COALESCE(SUM(CASE WHEN rba.disposition = 'DAMAGED' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "damagedFifoCost"
      FROM return_batch_allocations rba
      INNER JOIN return_items ri ON ri.id = rba."returnItemId" AND ri."shopId" = rba."shopId"
      INNER JOIN returns r ON r.id = ri."returnId" AND r."shopId" = ri."shopId"
      WHERE ${retWhereSql}
    `),
  ]);

  const salesRevenue = dec(saleAgg[0]?.grossRevenue);
  const cogs = dec(cogsAgg[0]?.totalCogs);
  const grossProfit = salesRevenue.sub(cogs);

  return {
    salesCount: saleAgg[0]?.eligibleCount ?? 0,
    cancelledSalesCount: saleAgg[0]?.cancelledCount ?? 0,
    salesRevenue,
    cogs,
    grossProfit,
    completedPaymentsReceived: dec(payAgg[0]?.completedPaid),
    refundsIssued: dec(payAgg[0]?.refundedPaid),
    receivedPurchaseCount: purAgg[0]?.purchaseCount ?? 0,
    receivedPurchaseAmount: dec(purAgg[0]?.purchaseAmount),
    returnCount: retAgg[0]?.returnCount ?? 0,
    returnAmount: dec(retAgg[0]?.totalReturnAmount),
    restockedReturnFifoCost: dec(retAllocAgg[0]?.restockedFifoCost),
    damagedReturnFifoCost: dec(retAllocAgg[0]?.damagedFifoCost),
  };
}

function pctChange(current: Prisma.Decimal, previous: Prisma.Decimal): number | null {
  if (previous.isZero()) {
    return current.isZero() ? 0 : null;
  }
  return Number(current.sub(previous).div(previous).mul(100).toFixed(2));
}

// ============================================================================
// 1. Dashboard Summary Report
// ============================================================================

export async function getDashboardReport(
  shopId: string,
  query: DashboardReportQuery
) {
  const bounds = buildDateRange(query.startDate, query.endDate);

  const [current, customerBalances, inventorySnapshot] = await Promise.all([
    computePeriodSnapshot(shopId, bounds),
    computeShopCustomerBalances(shopId),
    prisma.$queryRaw<
      Array<{
        totalProducts: number;
        totalInventoryQuantity: number;
        lowStockProductCount: number;
        outOfStockProductCount: number;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(p.id)::int AS "totalProducts",
        COALESCE(SUM(COALESCE(i.quantity, 0)), 0)::int AS "totalInventoryQuantity",
        COUNT(*) FILTER (WHERE i.id IS NOT NULL AND i.quantity > 0 AND i.quantity <= p."minimumStock")::int AS "lowStockProductCount",
        COUNT(*) FILTER (WHERE i.id IS NOT NULL AND i.quantity <= 0)::int AS "outOfStockProductCount"
      FROM products p
      LEFT JOIN inventories i ON i."productId" = p.id AND i."shopId" = p."shopId"
      WHERE p."shopId" = ${shopId}::uuid
    `),
  ]);

  let previousPeriodComparison: Record<string, unknown> | null = null;
  if (bounds.startInclusive && bounds.endExclusive) {
    const durationMs =
      bounds.endExclusive.getTime() - bounds.startInclusive.getTime();
    const prevBounds: DateRangeBounds = {
      startInclusive: new Date(bounds.startInclusive.getTime() - durationMs),
      endExclusive: bounds.startInclusive,
    };
    const prev = await computePeriodSnapshot(shopId, prevBounds);

    previousPeriodComparison = {
      previousRange: {
        startInclusive: prevBounds.startInclusive,
        endExclusive: prevBounds.endExclusive,
      },
      previous: {
        totalSalesCount: prev.salesCount,
        totalSalesRevenue: toMoney(prev.salesRevenue),
        totalCompletedPaymentsReceived: toMoney(prev.completedPaymentsReceived),
        totalPurchaseAmount: toMoney(prev.receivedPurchaseAmount),
        totalReturnAmount: toMoney(prev.returnAmount),
        totalRefundsIssued: toMoney(prev.refundsIssued),
        totalGrossProfit: toMoney(prev.grossProfit),
      },
      changes: {
        salesCountDelta: current.salesCount - prev.salesCount,
        salesRevenueDelta: toMoney(current.salesRevenue.sub(prev.salesRevenue)),
        salesRevenueChangePercent: pctChange(current.salesRevenue, prev.salesRevenue),
        completedPaymentsDelta: toMoney(
          current.completedPaymentsReceived.sub(prev.completedPaymentsReceived)
        ),
        completedPaymentsChangePercent: pctChange(
          current.completedPaymentsReceived,
          prev.completedPaymentsReceived
        ),
        grossProfitDelta: toMoney(current.grossProfit.sub(prev.grossProfit)),
        grossProfitChangePercent: pctChange(current.grossProfit, prev.grossProfit),
        purchaseAmountDelta: toMoney(
          current.receivedPurchaseAmount.sub(prev.receivedPurchaseAmount)
        ),
        returnAmountDelta: toMoney(current.returnAmount.sub(prev.returnAmount)),
      },
    };
  }

  const netSalesRevenue = current.salesRevenue.sub(current.returnAmount);
  const adjustedCogs = current.cogs.sub(current.restockedReturnFifoCost);
  const adjustedGrossProfit = netSalesRevenue.sub(adjustedCogs);
  const inv = inventorySnapshot[0];

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
    },
    metrics: {
      totalSalesCount: current.salesCount,
      cancelledSalesCount: current.cancelledSalesCount,
      totalSalesRevenue: toMoney(current.salesRevenue),
      netSalesRevenue: toMoney(netSalesRevenue),
      totalCompletedPaymentsReceived: toMoney(current.completedPaymentsReceived),
      totalRefundsIssued: toMoney(current.refundsIssued),
      netCashCollected: toMoney(
        current.completedPaymentsReceived.sub(current.refundsIssued)
      ),
      outstandingCustomerBalances: toMoney(
        customerBalances.outstandingCustomerBalances
      ),
      totalPurchaseCount: current.receivedPurchaseCount,
      totalPurchaseAmount: toMoney(current.receivedPurchaseAmount),
      totalReturnCount: current.returnCount,
      totalReturnAmount: toMoney(current.returnAmount),
      totalProducts: inv?.totalProducts ?? 0,
      totalInventoryQuantity: inv?.totalInventoryQuantity ?? 0,
      lowStockProductCount: inv?.lowStockProductCount ?? 0,
      outOfStockProductCount: inv?.outOfStockProductCount ?? 0,
      totalCogs: toMoney(current.cogs),
      totalGrossProfit: toMoney(current.grossProfit),
      adjustedGrossProfit: toMoney(adjustedGrossProfit),
    },
    previousPeriodComparison,
    definitions: {
      includedSaleStatusesForRevenue: ['COMPLETED', 'PARTIAL', 'REFUNDED'],
      excludedSaleStatusesForRevenue: ['CANCELLED'],
      includedPaymentStatusesForCollections: ['COMPLETED'],
      refundPaymentStatus: 'REFUNDED',
      includedPurchaseStatusesForExpenditure: ['RECEIVED'],
      outstandingBalanceFormula:
        'Sum across active non-CANCELLED/non-REFUNDED sales of max(0, (Sale.totalAmount - valid Return.totalReturnAmount) - (COMPLETED payments - REFUNDED payments))',
    },
  };
}

// ============================================================================
// 2. Sales Report
// ============================================================================

export async function getSalesReport(shopId: string, query: SalesReportQuery) {
  await verifyOptionalFilterOwnership(shopId, {
    productId: query.productId,
    categoryId: query.categoryId,
    userId: query.userId,
  });

  const bounds = buildDateRange(query.startDate, query.endDate);
  const itemLevelConditions: Prisma.Sql[] = [Prisma.sql`s."shopId" = ${shopId}::uuid`];
  const saleLevelConditions: Prisma.Sql[] = [Prisma.sql`s."shopId" = ${shopId}::uuid`];

  pushSqlDateConditions(itemLevelConditions, Prisma.sql`s."saleDate"`, bounds);
  pushSqlDateConditions(saleLevelConditions, Prisma.sql`s."saleDate"`, bounds);

  if (query.userId) {
    itemLevelConditions.push(Prisma.sql`s."userId" = ${query.userId}::uuid`);
    saleLevelConditions.push(Prisma.sql`s."userId" = ${query.userId}::uuid`);
  }

  if (query.saleStatus) {
    itemLevelConditions.push(Prisma.sql`s.status::text = ${query.saleStatus}`);
    saleLevelConditions.push(Prisma.sql`s.status::text = ${query.saleStatus}`);
  } else {
    itemLevelConditions.push(Prisma.sql`s.status != 'CANCELLED'`);
  }

  if (query.paymentStatus) {
    itemLevelConditions.push(
      Prisma.sql`s."paymentStatus"::text = ${query.paymentStatus}`
    );
    saleLevelConditions.push(
      Prisma.sql`s."paymentStatus"::text = ${query.paymentStatus}`
    );
  }

  if (query.productId) {
    itemLevelConditions.push(Prisma.sql`si."productId" = ${query.productId}::uuid`);
    saleLevelConditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM sale_items si2 WHERE si2."saleId" = s.id AND si2."shopId" = s."shopId" AND si2."productId" = ${query.productId}::uuid)`
    );
  }

  if (query.categoryId) {
    itemLevelConditions.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
    saleLevelConditions.push(
      Prisma.sql`EXISTS (SELECT 1 FROM sale_items si2 INNER JOIN products p2 ON p2.id = si2."productId" AND p2."shopId" = si2."shopId" WHERE si2."saleId" = s.id AND si2."shopId" = s."shopId" AND p2."categoryId" = ${query.categoryId}::uuid)`
    );
  }

  const itemWhereSql = Prisma.join(itemLevelConditions, ' AND ');
  const saleWhereSql = Prisma.join(saleLevelConditions, ' AND ');
  const hasItemScopeFilter = Boolean(query.productId || query.categoryId);

  const [
    summaryRows,
    bySaleStatusRows,
    byPaymentStatusRows,
    byDayRows,
    byMonthRows,
    byProductRows,
    byCashierRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        salesCount: number;
        totalUnitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "totalUnitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${itemWhereSql}
    `),
    prisma.$queryRaw<
      Array<{ status: SaleStatus; salesCount: number; totalAmount: string }>
    >(Prisma.sql`
      SELECT
        s.status,
        COUNT(*)::int AS "salesCount",
        COALESCE(SUM(s."totalAmount"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM sales s
      WHERE ${saleWhereSql}
      GROUP BY s.status
      ORDER BY s.status ASC
    `),
    prisma.$queryRaw<
      Array<{
        paymentStatus: SalePaymentStatus;
        salesCount: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        s."paymentStatus" AS "paymentStatus",
        COUNT(*)::int AS "salesCount",
        COALESCE(SUM(s."totalAmount"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM sales s
      WHERE ${saleWhereSql}
        ${query.saleStatus ? Prisma.empty : Prisma.sql`AND s.status != 'CANCELLED'`}
      GROUP BY s."paymentStatus"
      ORDER BY s."paymentStatus" ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        salesCount: number;
        unitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS period,
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${itemWhereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        salesCount: number;
        unitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(s."saleDate" AT TIME ZONE 'UTC', 'YYYY-MM') AS period,
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${itemWhereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        productName: string;
        sku: string;
        unit: string;
        categoryName: string;
        salesCount: number;
        unitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        p.id AS "productId",
        p.name AS "productName",
        p.sku,
        p.unit,
        c.name AS "categoryName",
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      INNER JOIN categories c ON c.id = p."categoryId" AND c."shopId" = p."shopId"
      WHERE ${itemWhereSql}
      GROUP BY p.id, p.name, p.sku, p.unit, c.name
      ORDER BY "unitsSold" DESC, "grossRevenue" DESC, p.name ASC
    `),
    prisma.$queryRaw<
      Array<{
        userId: string;
        fullName: string;
        role: string;
        salesCount: number;
        unitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        u.id AS "userId",
        u."fullName" AS "fullName",
        u.role::text AS role,
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN users u ON u.id = s."userId" AND u."shopId" = s."shopId"
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${itemWhereSql}
      GROUP BY u.id, u."fullName", u.role
      ORDER BY "grossRevenue" DESC, u."fullName" ASC
    `),
  ]);

  const totalSalesCount = summaryRows[0]?.salesCount ?? 0;
  const totalUnitsSold = summaryRows[0]?.totalUnitsSold ?? 0;
  const grossSalesRevenue = dec(summaryRows[0]?.grossRevenue);
  const averageSaleValue =
    totalSalesCount > 0 ? grossSalesRevenue.div(totalSalesCount) : dec(0);

  const salesByDay = byDayRows.map((r) => ({
    date: r.period,
    salesCount: r.salesCount,
    unitsSold: r.unitsSold,
    grossRevenue: toMoney(r.grossRevenue),
  }));

  const salesByMonth = byMonthRows.map((r) => ({
    month: r.period,
    salesCount: r.salesCount,
    unitsSold: r.unitsSold,
    grossRevenue: toMoney(r.grossRevenue),
  }));

  const salesByProduct = byProductRows.map((r) => ({
    productId: r.productId,
    productName: r.productName,
    sku: r.sku,
    unit: r.unit,
    categoryName: r.categoryName,
    salesCount: r.salesCount,
    unitsSold: r.unitsSold,
    grossRevenue: toMoney(r.grossRevenue),
  }));

  const salesByCashier = byCashierRows.map((r) => ({
    userId: r.userId,
    fullName: r.fullName,
    role: r.role,
    salesCount: r.salesCount,
    unitsSold: r.unitsSold,
    grossRevenue: toMoney(r.grossRevenue),
  }));

  const groupSource =
    query.groupBy === 'day'
      ? salesByDay
      : query.groupBy === 'month'
        ? salesByMonth
        : query.groupBy === 'product'
          ? salesByProduct
          : salesByCashier;

  const skip = (query.page - 1) * query.limit;
  const paginatedGroup = groupSource.slice(skip, skip + query.limit);

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      productId: query.productId ?? null,
      categoryId: query.categoryId ?? null,
      userId: query.userId ?? null,
      saleStatus: query.saleStatus ?? null,
      paymentStatus: query.paymentStatus ?? null,
      groupBy: query.groupBy,
    },
    summary: {
      totalSalesCount,
      totalUnitsSold,
      totalGrossSalesRevenue: toMoney(grossSalesRevenue),
      averageSaleValue: toMoney(averageSaleValue),
      pricingBasis: 'Historical SaleItem.quantity * SaleItem.unitPrice (excluding CANCELLED unless explicitly filtered)',
      filteredByProductOrCategory: hasItemScopeFilter,
    },
    salesBySaleStatus: bySaleStatusRows.map((r) => ({
      status: r.status,
      salesCount: r.salesCount,
      totalAmount: toMoney(r.totalAmount),
    })),
    salesByPaymentStatus: byPaymentStatusRows.map((r) => ({
      paymentStatus: r.paymentStatus,
      salesCount: r.salesCount,
      totalAmount: toMoney(r.totalAmount),
    })),
    bestSellingProducts: salesByProduct.slice(0, 10),
    salesByDay,
    salesByMonth,
    salesByProduct,
    salesByCashier,
    groupedResults: {
      groupBy: query.groupBy,
      rows: paginatedGroup,
      pagination: buildPagination(query.page, query.limit, groupSource.length),
    },
  };
}

// ============================================================================
// 3. Profit and Loss Report
// ============================================================================

export async function getProfitLossReport(
  shopId: string,
  query: ProfitLossReportQuery
) {
  await verifyOptionalFilterOwnership(shopId, {
    productId: query.productId,
    categoryId: query.categoryId,
  });

  const bounds = buildDateRange(query.startDate, query.endDate);

  const saleItemConds: Prisma.Sql[] = [
    Prisma.sql`s."shopId" = ${shopId}::uuid`,
    Prisma.sql`s.status != 'CANCELLED'`,
  ];
  pushSqlDateConditions(saleItemConds, Prisma.sql`s."saleDate"`, bounds);
  if (query.productId) {
    saleItemConds.push(Prisma.sql`si."productId" = ${query.productId}::uuid`);
  }
  if (query.categoryId) {
    saleItemConds.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
  }
  const saleItemWhereSql = Prisma.join(saleItemConds, ' AND ');

  const retItemConds: Prisma.Sql[] = [
    Prisma.sql`r."shopId" = ${shopId}::uuid`,
    Prisma.sql`r.status != 'REJECTED'`,
  ];
  pushSqlDateConditions(retItemConds, Prisma.sql`r."returnDate"`, bounds);
  if (query.productId) {
    retItemConds.push(Prisma.sql`ri."productId" = ${query.productId}::uuid`);
  }
  if (query.categoryId) {
    retItemConds.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
  }
  const retItemWhereSql = Prisma.join(retItemConds, ' AND ');

  const refundPayConds: Prisma.Sql[] = [
    Prisma.sql`pay."shopId" = ${shopId}::uuid`,
    Prisma.sql`pay.status = 'REFUNDED'`,
  ];
  pushSqlDateConditions(refundPayConds, Prisma.sql`pay."paymentDate"`, bounds);
  const refundPayWhereSql = Prisma.join(refundPayConds, ' AND ');

  const hasProductOrCategoryFilter = Boolean(query.productId || query.categoryId);

  const [
    revenueRows,
    cogsRows,
    retValueRows,
    retCostRows,
    refundRows,
    prodRevRows,
    prodCogsRows,
    prodRetValRows,
    prodRetCostRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{ salesCount: number; unitsSold: number; grossRevenue: string }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT s.id)::int AS "salesCount",
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${saleItemWhereSql}
    `),
    prisma.$queryRaw<Array<{ totalCogs: string }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(bc."quantityConsumed" * bc."unitCost"), 0)::numeric(14,2)::text AS "totalCogs"
      FROM batch_consumptions bc
      INNER JOIN sale_items si ON si.id = bc."saleItemId" AND si."shopId" = bc."shopId"
      INNER JOIN sales s ON s.id = si."saleId" AND s."shopId" = si."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${saleItemWhereSql}
    `),
    prisma.$queryRaw<
      Array<{
        returnTransactionsCount: number;
        returnedUnits: number;
        returnedSalesValue: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT r.id)::int AS "returnTransactionsCount",
        COALESCE(SUM(ri.quantity), 0)::int AS "returnedUnits",
        COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2)::text AS "returnedSalesValue"
      FROM returns r
      INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
      INNER JOIN products p ON p.id = ri."productId" AND p."shopId" = ri."shopId"
      WHERE ${retItemWhereSql}
    `),
    prisma.$queryRaw<
      Array<{
        restockedReturnFifoCost: string;
        damagedReturnFifoCost: string;
      }>
    >(Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN rba.disposition = 'RESTOCK' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "restockedReturnFifoCost",
        COALESCE(SUM(CASE WHEN rba.disposition = 'DAMAGED' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "damagedReturnFifoCost"
      FROM return_batch_allocations rba
      INNER JOIN return_items ri ON ri.id = rba."returnItemId" AND ri."shopId" = rba."shopId"
      INNER JOIN returns r ON r.id = ri."returnId" AND r."shopId" = ri."shopId"
      INNER JOIN products p ON p.id = ri."productId" AND p."shopId" = ri."shopId"
      WHERE ${retItemWhereSql}
    `),
    prisma.$queryRaw<Array<{ actualRefundsIssued: string }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(pay.amount), 0)::numeric(14,2)::text AS "actualRefundsIssued"
      FROM payments pay
      WHERE ${refundPayWhereSql}
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        productName: string;
        sku: string;
        unitsSold: number;
        grossRevenue: string;
      }>
    >(Prisma.sql`
      SELECT
        p.id AS "productId",
        p.name AS "productName",
        p.sku,
        COALESCE(SUM(si.quantity), 0)::int AS "unitsSold",
        COALESCE(SUM(si.quantity * si."unitPrice"), 0)::numeric(14,2)::text AS "grossRevenue"
      FROM sales s
      INNER JOIN sale_items si ON si."saleId" = s.id AND si."shopId" = s."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${saleItemWhereSql}
      GROUP BY p.id, p.name, p.sku
      ORDER BY "grossRevenue" DESC, p.name ASC
    `),
    prisma.$queryRaw<Array<{ productId: string; cogs: string }>>(Prisma.sql`
      SELECT
        si."productId",
        COALESCE(SUM(bc."quantityConsumed" * bc."unitCost"), 0)::numeric(14,2)::text AS cogs
      FROM batch_consumptions bc
      INNER JOIN sale_items si ON si.id = bc."saleItemId" AND si."shopId" = bc."shopId"
      INNER JOIN sales s ON s.id = si."saleId" AND s."shopId" = si."shopId"
      INNER JOIN products p ON p.id = si."productId" AND p."shopId" = si."shopId"
      WHERE ${saleItemWhereSql}
      GROUP BY si."productId"
    `),
    prisma.$queryRaw<
      Array<{ productId: string; returnedUnits: number; returnedValue: string }>
    >(Prisma.sql`
      SELECT
        ri."productId",
        COALESCE(SUM(ri.quantity), 0)::int AS "returnedUnits",
        COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2)::text AS "returnedValue"
      FROM returns r
      INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
      INNER JOIN products p ON p.id = ri."productId" AND p."shopId" = ri."shopId"
      WHERE ${retItemWhereSql}
      GROUP BY ri."productId"
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        restockedFifoCost: string;
        damagedFifoCost: string;
      }>
    >(Prisma.sql`
      SELECT
        ri."productId",
        COALESCE(SUM(CASE WHEN rba.disposition = 'RESTOCK' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "restockedFifoCost",
        COALESCE(SUM(CASE WHEN rba.disposition = 'DAMAGED' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "damagedFifoCost"
      FROM return_batch_allocations rba
      INNER JOIN return_items ri ON ri.id = rba."returnItemId" AND ri."shopId" = rba."shopId"
      INNER JOIN returns r ON r.id = ri."returnId" AND r."shopId" = ri."shopId"
      INNER JOIN products p ON p.id = ri."productId" AND p."shopId" = ri."shopId"
      WHERE ${retItemWhereSql}
      GROUP BY ri."productId"
    `),
  ]);

  const grossRevenue = dec(revenueRows[0]?.grossRevenue);
  const cogs = dec(cogsRows[0]?.totalCogs);
  const grossProfit = grossRevenue.sub(cogs);
  const grossMarginPercent = grossRevenue.gt(0)
    ? Number(grossProfit.div(grossRevenue).mul(100).toFixed(2))
    : 0;

  const returnedSalesValue = dec(retValueRows[0]?.returnedSalesValue);
  const actualRefundsIssued = dec(refundRows[0]?.actualRefundsIssued);
  const restockedReturnFifoCost = dec(retCostRows[0]?.restockedReturnFifoCost);
  const damagedReturnFifoCost = dec(retCostRows[0]?.damagedReturnFifoCost);

  const netSalesRevenue = grossRevenue.sub(returnedSalesValue);
  const adjustedCogs = cogs.sub(restockedReturnFifoCost);
  const adjustedGrossProfit = netSalesRevenue.sub(adjustedCogs);
  const adjustedMarginPercent = netSalesRevenue.gt(0)
    ? Number(adjustedGrossProfit.div(netSalesRevenue).mul(100).toFixed(2))
    : 0;

  const cogsByProd = new Map(prodCogsRows.map((r) => [r.productId, dec(r.cogs)]));
  const retValByProd = new Map(
    prodRetValRows.map((r) => [
      r.productId,
      { units: r.returnedUnits, value: dec(r.returnedValue) },
    ])
  );
  const retCostByProd = new Map(
    prodRetCostRows.map((r) => [
      r.productId,
      {
        restocked: dec(r.restockedFifoCost),
        damaged: dec(r.damagedFifoCost),
      },
    ])
  );

  const allProductBreakdown = prodRevRows.map((row) => {
    const rev = dec(row.grossRevenue);
    const prodCogs = cogsByProd.get(row.productId) ?? dec(0);
    const prodGross = rev.sub(prodCogs);
    const retVal = retValByProd.get(row.productId) ?? { units: 0, value: dec(0) };
    const retCost = retCostByProd.get(row.productId) ?? {
      restocked: dec(0),
      damaged: dec(0),
    };
    const netRev = rev.sub(retVal.value);
    const adjCogs = prodCogs.sub(retCost.restocked);
    const adjProfit = netRev.sub(adjCogs);

    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      unitsSold: row.unitsSold,
      returnedUnits: retVal.units,
      grossRevenue: toMoney(rev),
      cogs: toMoney(prodCogs),
      grossProfit: toMoney(prodGross),
      returnedSalesValue: toMoney(retVal.value),
      restockedReturnFifoCost: toMoney(retCost.restocked),
      damagedReturnFifoCost: toMoney(retCost.damaged),
      netSalesRevenue: toMoney(netRev),
      adjustedCogs: toMoney(adjCogs),
      adjustedGrossProfit: toMoney(adjProfit),
    };
  });

  const skip = (query.page - 1) * query.limit;
  const paginatedProducts = allProductBreakdown.slice(skip, skip + query.limit);

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      productId: query.productId ?? null,
      categoryId: query.categoryId ?? null,
    },
    summary: {
      eligibleSalesCount: revenueRows[0]?.salesCount ?? 0,
      unitsSold: revenueRows[0]?.unitsSold ?? 0,
      returnTransactionsCount: retValueRows[0]?.returnTransactionsCount ?? 0,
      returnedUnits: retValueRows[0]?.returnedUnits ?? 0,
      revenue: toMoney(grossRevenue),
      cogs: toMoney(cogs),
      grossProfit: toMoney(grossProfit),
      grossMarginPercent,
      returnedSalesValue: toMoney(returnedSalesValue),
      actualRefundsIssued: toMoney(actualRefundsIssued),
      restockedReturnFifoCost: toMoney(restockedReturnFifoCost),
      damagedReturnFifoCost: toMoney(damagedReturnFifoCost),
      netSalesRevenue: toMoney(netSalesRevenue),
      adjustedCogs: toMoney(adjustedCogs),
      adjustedGrossProfit: toMoney(adjustedGrossProfit),
      adjustedMarginPercent,
      refundMetricScope: hasProductOrCategoryFilter
        ? 'Shop/period-level REFUNDED payments (payments are linked to Return/Sale transactions rather than individual product lines)'
        : 'Matching shop/period REFUNDED payments',
    },
    productBreakdown: paginatedProducts,
    pagination: buildPagination(query.page, query.limit, allProductBreakdown.length),
    accountingDefinitions: {
      revenue:
        'Sum of historical SaleItem.quantity * SaleItem.unitPrice for eligible sales (COMPLETED, PARTIAL, REFUNDED; excluding CANCELLED)',
      cogs: 'Sum of BatchConsumption.quantityConsumed * BatchConsumption.unitCost across eligible sales',
      grossProfit: 'revenue - cogs',
      returnedSalesValue:
        'Sum of valid (non-REJECTED) ReturnItem.quantity * ReturnItem.unitPrice using historical SaleItem.unitPrice',
      actualRefundsIssued:
        'Sum of Payment.amount where status = REFUNDED (strictly distinct from sales revenue and limited to actual completed payments reversed)',
      restockedReturnFifoCost:
        'Sum of ReturnBatchAllocation.quantity * ReturnBatchAllocation.unitCost for RESTOCK items (restored to FIFO inventory batches)',
      damagedReturnFifoCost:
        'Sum of ReturnBatchAllocation.quantity * ReturnBatchAllocation.unitCost for DAMAGED items (non-resellable cost retained in Adjusted COGS)',
      netSalesRevenue: 'revenue - returnedSalesValue',
      adjustedCogs: 'cogs - restockedReturnFifoCost',
      adjustedGrossProfit: 'netSalesRevenue - adjustedCogs',
    },
  };
}

// ============================================================================
// 4. Purchase Report
// ============================================================================

export async function getPurchaseReport(
  shopId: string,
  query: PurchaseReportQuery
) {
  await verifyOptionalFilterOwnership(shopId, { supplierId: query.supplierId });

  const bounds = buildDateRange(query.startDate, query.endDate);
  const allConds: Prisma.Sql[] = [Prisma.sql`pu."shopId" = ${shopId}::uuid`];
  pushSqlDateConditions(allConds, Prisma.sql`pu."purchaseDate"`, bounds);
  if (query.supplierId) {
    allConds.push(Prisma.sql`pu."supplierId" = ${query.supplierId}::uuid`);
  }
  if (query.status) {
    allConds.push(Prisma.sql`pu.status::text = ${query.status}`);
  }
  const allWhereSql = Prisma.join(allConds, ' AND ');

  const receivedConds: Prisma.Sql[] = [
    Prisma.sql`pu."shopId" = ${shopId}::uuid`,
    Prisma.sql`pu.status = 'RECEIVED'`,
  ];
  pushSqlDateConditions(receivedConds, Prisma.sql`pu."purchaseDate"`, bounds);
  if (query.supplierId) {
    receivedConds.push(Prisma.sql`pu."supplierId" = ${query.supplierId}::uuid`);
  }
  if (query.status && query.status !== PurchaseStatus.RECEIVED) {
    // Caller explicitly filtered for non-RECEIVED status (e.g. DRAFT), so received expenditure in filtered view is 0
    receivedConds.push(Prisma.sql`1 = 0`);
  }
  const receivedWhereSql = Prisma.join(receivedConds, ' AND ');

  const [
    statusBreakdownRows,
    receivedSummaryRows,
    byDayRows,
    byMonthRows,
    bySupplierRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        status: PurchaseStatus;
        purchaseCount: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        pu.status,
        COUNT(*)::int AS "purchaseCount",
        COALESCE(SUM(pu."totalAmount"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM purchases pu
      WHERE ${allWhereSql}
      GROUP BY pu.status
      ORDER BY pu.status ASC
    `),
    prisma.$queryRaw<
      Array<{
        receivedPurchaseCount: number;
        receivedUnits: number;
        receivedValue: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT pu.id)::int AS "receivedPurchaseCount",
        COALESCE(SUM(pi.quantity), 0)::int AS "receivedUnits",
        COALESCE(SUM(pi.quantity * pi."unitCost"), 0)::numeric(14,2)::text AS "receivedValue"
      FROM purchases pu
      INNER JOIN purchase_items pi ON pi."purchaseId" = pu.id AND pi."shopId" = pu."shopId"
      WHERE ${receivedWhereSql}
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        purchaseCount: number;
        totalUnits: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(pu."purchaseDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS period,
        COUNT(DISTINCT pu.id)::int AS "purchaseCount",
        COALESCE(SUM(pi.quantity), 0)::int AS "totalUnits",
        COALESCE(SUM(pi.quantity * pi."unitCost"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM purchases pu
      INNER JOIN purchase_items pi ON pi."purchaseId" = pu.id AND pi."shopId" = pu."shopId"
      WHERE ${receivedWhereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        purchaseCount: number;
        totalUnits: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(pu."purchaseDate" AT TIME ZONE 'UTC', 'YYYY-MM') AS period,
        COUNT(DISTINCT pu.id)::int AS "purchaseCount",
        COALESCE(SUM(pi.quantity), 0)::int AS "totalUnits",
        COALESCE(SUM(pi.quantity * pi."unitCost"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM purchases pu
      INNER JOIN purchase_items pi ON pi."purchaseId" = pu.id AND pi."shopId" = pu."shopId"
      WHERE ${receivedWhereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw<
      Array<{
        supplierId: string;
        supplierName: string;
        purchaseCount: number;
        totalUnits: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        sup.id AS "supplierId",
        sup.name AS "supplierName",
        COUNT(DISTINCT pu.id)::int AS "purchaseCount",
        COALESCE(SUM(pi.quantity), 0)::int AS "totalUnits",
        COALESCE(SUM(pi.quantity * pi."unitCost"), 0)::numeric(14,2)::text AS "totalAmount"
      FROM purchases pu
      INNER JOIN suppliers sup ON sup.id = pu."supplierId" AND sup."shopId" = pu."shopId"
      INNER JOIN purchase_items pi ON pi."purchaseId" = pu.id AND pi."shopId" = pu."shopId"
      WHERE ${receivedWhereSql}
      GROUP BY sup.id, sup.name
      ORDER BY "totalAmount" DESC, sup.name ASC
    `),
  ]);

  const { pendingAndDraftList, totalPurchaseCount } = await (async () => {
    const where: Prisma.PurchaseWhereInput = {
      shopId,
      ...(query.supplierId ? { supplierId: query.supplierId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(buildPrismaDateFilter(bounds)
        ? { purchaseDate: buildPrismaDateFilter(bounds) }
        : {}),
    };
    const [countAll, nonReceivedRows] = await Promise.all([
      prisma.purchase.count({ where }),
      prisma.purchase.findMany({
        where: {
          ...where,
          status: { in: [PurchaseStatus.DRAFT, PurchaseStatus.PENDING] },
        },
        select: {
          id: true,
          referenceNumber: true,
          purchaseDate: true,
          totalAmount: true,
          status: true,
          supplier: { select: { id: true, name: true } },
        },
        orderBy: { purchaseDate: 'desc' },
        take: 25,
      }),
    ]);

    return {
      totalPurchaseCount: countAll,
      pendingAndDraftList: nonReceivedRows.map((r) => ({
        id: r.id,
        referenceNumber: r.referenceNumber,
        purchaseDate: r.purchaseDate,
        totalAmount: toMoney(r.totalAmount),
        status: r.status,
        supplier: r.supplier,
      })),
    };
  })();

  const purchasesByDay = byDayRows.map((r) => ({
    date: r.period,
    purchaseCount: r.purchaseCount,
    totalUnits: r.totalUnits,
    totalAmount: toMoney(r.totalAmount),
  }));

  const purchasesByMonth = byMonthRows.map((r) => ({
    month: r.period,
    purchaseCount: r.purchaseCount,
    totalUnits: r.totalUnits,
    totalAmount: toMoney(r.totalAmount),
  }));

  const purchasesBySupplier = bySupplierRows.map((r) => ({
    supplierId: r.supplierId,
    supplierName: r.supplierName,
    purchaseCount: r.purchaseCount,
    totalUnits: r.totalUnits,
    totalAmount: toMoney(r.totalAmount),
  }));

  const groupSource =
    query.groupBy === 'day'
      ? purchasesByDay
      : query.groupBy === 'month'
        ? purchasesByMonth
        : purchasesBySupplier;

  const skip = (query.page - 1) * query.limit;
  const paginatedGroup = groupSource.slice(skip, skip + query.limit);

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      supplierId: query.supplierId ?? null,
      status: query.status ?? null,
      groupBy: query.groupBy,
    },
    summary: {
      totalPurchaseCount,
      receivedPurchaseCount: receivedSummaryRows[0]?.receivedPurchaseCount ?? 0,
      totalReceivedPurchaseValue: toMoney(receivedSummaryRows[0]?.receivedValue),
      totalReceivedUnits: receivedSummaryRows[0]?.receivedUnits ?? 0,
      expenditureBasis: 'Only RECEIVED purchases count toward received inventory expenditure; DRAFT, PENDING, and CANCELLED purchases are excluded from expenditure totals',
    },
    purchaseStatusBreakdown: statusBreakdownRows.map((r) => ({
      status: r.status,
      purchaseCount: r.purchaseCount,
      totalAmount: toMoney(r.totalAmount),
    })),
    pendingAndDraftPurchases: pendingAndDraftList,
    topSuppliers: purchasesBySupplier.slice(0, 10),
    purchasesByDay,
    purchasesByMonth,
    purchasesBySupplier,
    groupedResults: {
      groupBy: query.groupBy,
      rows: paginatedGroup,
      pagination: buildPagination(query.page, query.limit, groupSource.length),
    },
  };
}

// ============================================================================
// 5. Inventory Report
// ============================================================================

export async function getInventoryReport(
  shopId: string,
  query: InventoryReportQuery
) {
  await verifyOptionalFilterOwnership(shopId, {
    categoryId: query.categoryId,
    productId: query.productId,
  });

  const whereConds: Prisma.Sql[] = [Prisma.sql`p."shopId" = ${shopId}::uuid`];
  if (query.categoryId) {
    whereConds.push(Prisma.sql`p."categoryId" = ${query.categoryId}::uuid`);
  }
  if (query.productId) {
    whereConds.push(Prisma.sql`p.id = ${query.productId}::uuid`);
  }
  const baseWhereSql = Prisma.join(whereConds, ' AND ');

  const rows = await prisma.$queryRaw<
    Array<{
      productId: string;
      productName: string;
      sku: string;
      unit: string;
      categoryId: string;
      categoryName: string;
      minimumStock: number;
      hasInventoryRow: boolean;
      inventoryQuantity: number;
      batchRemainingQuantity: number;
      fifoValuation: string;
      sellingPrice: string;
    }>
  >(Prisma.sql`
    WITH batch_agg AS (
      SELECT
        ib."productId",
        COALESCE(SUM(ib."remainingQuantity"), 0)::int AS "batchRemainingQty",
        COALESCE(SUM(ib."remainingQuantity" * ib."unitCost"), 0)::numeric(14,2)::text AS "fifoValuation"
      FROM inventory_batches ib
      WHERE ib."shopId" = ${shopId}::uuid
        AND ib."remainingQuantity" > 0
      GROUP BY ib."productId"
    )
    SELECT
      p.id AS "productId",
      p.name AS "productName",
      p.sku,
      p.unit,
      c.id AS "categoryId",
      c.name AS "categoryName",
      p."minimumStock"::int AS "minimumStock",
      (i.id IS NOT NULL) AS "hasInventoryRow",
      COALESCE(i.quantity, 0)::int AS "inventoryQuantity",
      COALESCE(ba."batchRemainingQty", 0)::int AS "batchRemainingQuantity",
      COALESCE(ba."fifoValuation", '0.00') AS "fifoValuation",
      p."sellingPrice"::numeric(12,2)::text AS "sellingPrice"
    FROM products p
    INNER JOIN categories c ON c.id = p."categoryId" AND c."shopId" = p."shopId"
    LEFT JOIN inventories i ON i."productId" = p.id AND i."shopId" = p."shopId"
    LEFT JOIN batch_agg ba ON ba."productId" = p.id
    WHERE ${baseWhereSql}
  `);

  let totalInventoryQuantity = 0;
  let inStockProductsCount = 0;
  let healthyStockProductsCount = 0;
  let lowStockProductsCount = 0;
  let outOfStockProductsCount = 0;
  let totalFifoValuation = dec(0);
  let discrepancyCount = 0;

  const categoryMap = new Map<
    string,
    {
      categoryId: string;
      categoryName: string;
      productCount: number;
      totalQuantity: number;
      totalFifoValuation: Prisma.Decimal;
    }
  >();

  const enriched = rows.map((row) => {
    const qty = row.inventoryQuantity;
    const minStock = row.minimumStock;
    const fifoVal = dec(row.fifoValuation);
    const discrepancy = qty - row.batchRemainingQuantity;
    const hasDiscrepancy = discrepancy !== 0;

    let stockStatus: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
    if (qty <= 0) {
      stockStatus = 'OUT_OF_STOCK';
      if (row.hasInventoryRow) outOfStockProductsCount += 1;
    } else if (qty <= minStock) {
      stockStatus = 'LOW_STOCK';
      inStockProductsCount += 1;
      lowStockProductsCount += 1;
    } else {
      stockStatus = 'IN_STOCK';
      inStockProductsCount += 1;
      healthyStockProductsCount += 1;
    }

    totalInventoryQuantity += qty;
    totalFifoValuation = totalFifoValuation.add(fifoVal);
    if (hasDiscrepancy) discrepancyCount += 1;

    const catEntry = categoryMap.get(row.categoryId) ?? {
      categoryId: row.categoryId,
      categoryName: row.categoryName,
      productCount: 0,
      totalQuantity: 0,
      totalFifoValuation: dec(0),
    };
    catEntry.productCount += 1;
    catEntry.totalQuantity += qty;
    catEntry.totalFifoValuation = catEntry.totalFifoValuation.add(fifoVal);
    categoryMap.set(row.categoryId, catEntry);

    return {
      productId: row.productId,
      productName: row.productName,
      sku: row.sku,
      unit: row.unit,
      category: {
        id: row.categoryId,
        name: row.categoryName,
      },
      inventoryQuantity: qty,
      batchRemainingQuantity: row.batchRemainingQuantity,
      quantityDiscrepancy: discrepancy,
      hasQuantityDiscrepancy: hasDiscrepancy,
      minimumStock: minStock,
      stockStatus,
      fifoValuation: toMoney(fifoVal),
      currentSellingPrice: toMoney(row.sellingPrice),
      hasInventoryRow: row.hasInventoryRow,
    };
  });

  const filtered = enriched.filter((item) => {
    if (query.stockStatus === 'ALL') return true;
    return item.stockStatus === query.stockStatus;
  });

  const dir = query.order === 'desc' ? -1 : 1;
  filtered.sort((a, b) => {
    if (query.sortBy === 'quantity') {
      return (a.inventoryQuantity - b.inventoryQuantity) * dir;
    }
    if (query.sortBy === 'valuation') {
      return (a.fifoValuation - b.fifoValuation) * dir;
    }
    if (query.sortBy === 'minimumStock') {
      return (a.minimumStock - b.minimumStock) * dir;
    }
    return a.productName.localeCompare(b.productName) * dir;
  });

  const skip = (query.page - 1) * query.limit;
  const paginatedProducts = filtered.slice(skip, skip + query.limit);

  const inventoryByCategory = [...categoryMap.values()]
    .sort((a, b) => b.totalFifoValuation.cmp(a.totalFifoValuation))
    .map((cat) => ({
      categoryId: cat.categoryId,
      categoryName: cat.categoryName,
      productCount: cat.productCount,
      totalQuantity: cat.totalQuantity,
      totalFifoValuation: toMoney(cat.totalFifoValuation),
    }));

  return {
    filters: {
      categoryId: query.categoryId ?? null,
      productId: query.productId ?? null,
      stockStatus: query.stockStatus,
      sortBy: query.sortBy,
      order: query.order,
    },
    summary: {
      totalProducts: rows.length,
      totalInventoryQuantity,
      inStockProducts: inStockProductsCount,
      healthyStockProducts: healthyStockProductsCount,
      lowStockProducts: lowStockProductsCount,
      outOfStockProducts: outOfStockProductsCount,
      totalFifoValuation: toMoney(totalFifoValuation),
      discrepancyProductsCount: discrepancyCount,
      valuationFormula:
        'Sum of (InventoryBatch.remainingQuantity * InventoryBatch.unitCost) for remainingQuantity > 0; Inventory.quantity remains authoritative for sellable stock',
    },
    inventoryByCategory,
    products: paginatedProducts,
    pagination: buildPagination(query.page, query.limit, filtered.length),
  };
}

// ============================================================================
// 6. Payment Report
// ============================================================================

export async function getPaymentReport(
  shopId: string,
  query: PaymentReportQuery
) {
  const bounds = buildDateRange(query.startDate, query.endDate);
  const conds: Prisma.Sql[] = [Prisma.sql`p."shopId" = ${shopId}::uuid`];
  pushSqlDateConditions(conds, Prisma.sql`p."paymentDate"`, bounds);
  if (query.paymentMethod) {
    conds.push(Prisma.sql`p."paymentMethod"::text = ${query.paymentMethod}`);
  }
  if (query.paymentStatus) {
    conds.push(Prisma.sql`p.status::text = ${query.paymentStatus}`);
  }
  const whereSql = Prisma.join(conds, ' AND ');

  const prismaWhere: Prisma.PaymentWhereInput = {
    shopId,
    ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}),
    ...(query.paymentStatus ? { status: query.paymentStatus } : {}),
    ...(buildPrismaDateFilter(bounds)
      ? { paymentDate: buildPrismaDateFilter(bounds) }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [
    statusSummaryRows,
    methodBreakdownRows,
    byDayRows,
    byMonthRows,
    customerBalances,
    totalRows,
    paymentRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        status: PaymentStatus;
        paymentCount: number;
        totalAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        p.status,
        COUNT(*)::int AS "paymentCount",
        COALESCE(SUM(p.amount), 0)::numeric(14,2)::text AS "totalAmount"
      FROM payments p
      WHERE ${whereSql}
      GROUP BY p.status
      ORDER BY p.status ASC
    `),
    prisma.$queryRaw<
      Array<{
        paymentMethod: PaymentMethod;
        completedCount: number;
        completedAmount: string;
        refundedCount: number;
        refundedAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        p."paymentMethod" AS "paymentMethod",
        COUNT(*) FILTER (WHERE p.status = 'COMPLETED')::int AS "completedCount",
        COALESCE(SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "completedAmount",
        COUNT(*) FILTER (WHERE p.status = 'REFUNDED')::int AS "refundedCount",
        COALESCE(SUM(CASE WHEN p.status = 'REFUNDED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "refundedAmount"
      FROM payments p
      WHERE ${whereSql}
      GROUP BY p."paymentMethod"
      ORDER BY p."paymentMethod" ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        completedCount: number;
        completedAmount: string;
        refundedCount: number;
        refundedAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(p."paymentDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS period,
        COUNT(*) FILTER (WHERE p.status = 'COMPLETED')::int AS "completedCount",
        COALESCE(SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "completedAmount",
        COUNT(*) FILTER (WHERE p.status = 'REFUNDED')::int AS "refundedCount",
        COALESCE(SUM(CASE WHEN p.status = 'REFUNDED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "refundedAmount"
      FROM payments p
      WHERE ${whereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        completedCount: number;
        completedAmount: string;
        refundedCount: number;
        refundedAmount: string;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(p."paymentDate" AT TIME ZONE 'UTC', 'YYYY-MM') AS period,
        COUNT(*) FILTER (WHERE p.status = 'COMPLETED')::int AS "completedCount",
        COALESCE(SUM(CASE WHEN p.status = 'COMPLETED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "completedAmount",
        COUNT(*) FILTER (WHERE p.status = 'REFUNDED')::int AS "refundedCount",
        COALESCE(SUM(CASE WHEN p.status = 'REFUNDED' THEN p.amount ELSE 0 END), 0)::numeric(14,2)::text AS "refundedAmount"
      FROM payments p
      WHERE ${whereSql}
      GROUP BY period
      ORDER BY period ASC
    `),
    computeShopCustomerBalances(shopId),
    prisma.payment.count({ where: prismaWhere }),
    prisma.payment.findMany({
      where: prismaWhere,
      select: {
        id: true,
        saleId: true,
        returnId: true,
        amount: true,
        paymentMethod: true,
        paymentDate: true,
        referenceNumber: true,
        status: true,
        sale: { select: { saleNumber: true } },
      },
      orderBy: [{ paymentDate: 'desc' }, { id: 'desc' }],
      skip,
      take: query.limit,
    }),
  ]);

  let completedReceived = dec(0);
  let completedCount = 0;
  let refundedTotal = dec(0);
  let refundedCount = 0;
  let pendingAmount = dec(0);
  let pendingCount = 0;
  let failedCount = 0;
  let voidedCount = 0;

  for (const row of statusSummaryRows) {
    const amt = dec(row.totalAmount);
    if (row.status === PaymentStatus.COMPLETED) {
      completedReceived = amt;
      completedCount = row.paymentCount;
    } else if (row.status === PaymentStatus.REFUNDED) {
      refundedTotal = amt;
      refundedCount = row.paymentCount;
    } else if (row.status === PaymentStatus.PENDING) {
      pendingAmount = amt;
      pendingCount = row.paymentCount;
    } else if (row.status === PaymentStatus.FAILED) {
      failedCount = row.paymentCount;
    } else if (row.status === PaymentStatus.VOIDED) {
      voidedCount = row.paymentCount;
    }
  }

  const netRecordedPaymentAmount = completedReceived.sub(refundedTotal);

  const methodMap = new Map(
    methodBreakdownRows.map((r) => [
      r.paymentMethod,
      {
        completedCount: r.completedCount,
        completedAmount: dec(r.completedAmount),
        refundedCount: r.refundedCount,
        refundedAmount: dec(r.refundedAmount),
      },
    ])
  );

  const methodDetails = (method: PaymentMethod) => {
    const m = methodMap.get(method) ?? {
      completedCount: 0,
      completedAmount: dec(0),
      refundedCount: 0,
      refundedAmount: dec(0),
    };
    return {
      paymentMethod: method,
      completedCount: m.completedCount,
      completedAmount: toMoney(m.completedAmount),
      refundedCount: m.refundedCount,
      refundedAmount: toMoney(m.refundedAmount),
      netAmount: toMoney(m.completedAmount.sub(m.refundedAmount)),
    };
  };

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      paymentMethod: query.paymentMethod ?? null,
      paymentStatus: query.paymentStatus ?? null,
    },
    summary: {
      reportingBasis:
        'Displays both Gross Collections (status = COMPLETED) and Net Collections (COMPLETED - REFUNDED); excludes PENDING, FAILED, and VOIDED payments from received totals',
      totalCompletedPaymentsReceived: toMoney(completedReceived),
      completedPaymentsCount: completedCount,
      totalRefundedPayments: toMoney(refundedTotal),
      refundedPaymentsCount: refundedCount,
      netRecordedPaymentAmount: toMoney(netRecordedPaymentAmount),
      pendingPaymentsCount: pendingCount,
      pendingPaymentsAmount: toMoney(pendingAmount),
      failedPaymentsCount: failedCount,
      voidedPaymentsCount: voidedCount,
      totalPaymentRecords: totalRows,
      outstandingCustomerBalances: toMoney(
        customerBalances.outstandingCustomerBalances
      ),
      fullyPaidSalesCount: customerBalances.fullyPaidSalesCount,
      partiallyPaidSalesCount: customerBalances.partiallyPaidSalesCount,
      unpaidSalesCount: customerBalances.unpaidSalesCount,
    },
    paymentMethods: {
      cash: methodDetails(PaymentMethod.CASH),
      bankTransfer: methodDetails(PaymentMethod.BANK_TRANSFER),
      mobileMoney: methodDetails(PaymentMethod.MOBILE_MONEY),
      other: methodDetails(PaymentMethod.OTHER),
      breakdown: [
        methodDetails(PaymentMethod.CASH),
        methodDetails(PaymentMethod.BANK_TRANSFER),
        methodDetails(PaymentMethod.MOBILE_MONEY),
        methodDetails(PaymentMethod.OTHER),
      ],
    },
    paymentsByDay: byDayRows.map((r) => {
      const c = dec(r.completedAmount);
      const rf = dec(r.refundedAmount);
      return {
        date: r.period,
        completedCount: r.completedCount,
        completedAmount: toMoney(c),
        refundedCount: r.refundedCount,
        refundedAmount: toMoney(rf),
        netAmount: toMoney(c.sub(rf)),
      };
    }),
    paymentsByMonth: byMonthRows.map((r) => {
      const c = dec(r.completedAmount);
      const rf = dec(r.refundedAmount);
      return {
        month: r.period,
        completedCount: r.completedCount,
        completedAmount: toMoney(c),
        refundedCount: r.refundedCount,
        refundedAmount: toMoney(rf),
        netAmount: toMoney(c.sub(rf)),
      };
    }),
    payments: paymentRows.map((p) => ({
      id: p.id,
      saleId: p.saleId,
      saleNumber: p.sale.saleNumber,
      returnId: p.returnId,
      amount: toMoney(p.amount),
      paymentMethod: p.paymentMethod,
      paymentDate: p.paymentDate,
      referenceNumber: p.referenceNumber,
      status: p.status,
    })),
    pagination: buildPagination(query.page, query.limit, totalRows),
  };
}

// ============================================================================
// 7. Returns Report
// ============================================================================

export async function getReturnsReport(
  shopId: string,
  query: ReturnsReportQuery
) {
  await verifyOptionalFilterOwnership(shopId, { productId: query.productId });

  const bounds = buildDateRange(query.startDate, query.endDate);
  const itemConds: Prisma.Sql[] = [Prisma.sql`r."shopId" = ${shopId}::uuid`];
  const returnConds: Prisma.Sql[] = [Prisma.sql`r."shopId" = ${shopId}::uuid`];

  pushSqlDateConditions(itemConds, Prisma.sql`r."returnDate"`, bounds);
  pushSqlDateConditions(returnConds, Prisma.sql`r."returnDate"`, bounds);

  if (query.status) {
    itemConds.push(Prisma.sql`r.status::text = ${query.status}`);
    returnConds.push(Prisma.sql`r.status::text = ${query.status}`);
  } else {
    itemConds.push(Prisma.sql`r.status != 'REJECTED'`);
    returnConds.push(Prisma.sql`r.status != 'REJECTED'`);
  }

  if (query.productId) {
    itemConds.push(Prisma.sql`ri."productId" = ${query.productId}::uuid`);
    returnConds.push(
      Prisma.sql`EXISTS (SELECT 1 FROM return_items ri2 WHERE ri2."returnId" = r.id AND ri2."shopId" = r."shopId" AND ri2."productId" = ${query.productId}::uuid)`
    );
  }

  if (query.disposition) {
    itemConds.push(Prisma.sql`ri.disposition::text = ${query.disposition}`);
    returnConds.push(
      Prisma.sql`EXISTS (SELECT 1 FROM return_items ri2 WHERE ri2."returnId" = r.id AND ri2."shopId" = r."shopId" AND ri2.disposition::text = ${query.disposition})`
    );
  }

  const itemWhereSql = Prisma.join(itemConds, ' AND ');
  const returnWhereSql = Prisma.join(returnConds, ' AND ');

  const [
    itemSummaryRows,
    refundSummaryRows,
    fifoAllocRows,
    byProductRows,
    byDayRows,
    byMonthRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        returnTransactionsCount: number;
        totalReturnedUnits: number;
        totalReturnValue: string;
        restockedQuantity: number;
        restockedReturnValue: string;
        damagedQuantity: number;
        damagedReturnValue: string;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(DISTINCT r.id)::int AS "returnTransactionsCount",
        COALESCE(SUM(ri.quantity), 0)::int AS "totalReturnedUnits",
        COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2)::text AS "totalReturnValue",
        COALESCE(SUM(CASE WHEN ri.disposition = 'RESTOCK' THEN ri.quantity ELSE 0 END), 0)::int AS "restockedQuantity",
        COALESCE(SUM(CASE WHEN ri.disposition = 'RESTOCK' THEN ri.quantity * ri."unitPrice" ELSE 0 END), 0)::numeric(14,2)::text AS "restockedReturnValue",
        COALESCE(SUM(CASE WHEN ri.disposition = 'DAMAGED' THEN ri.quantity ELSE 0 END), 0)::int AS "damagedQuantity",
        COALESCE(SUM(CASE WHEN ri.disposition = 'DAMAGED' THEN ri.quantity * ri."unitPrice" ELSE 0 END), 0)::numeric(14,2)::text AS "damagedReturnValue"
      FROM returns r
      INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
      WHERE ${itemWhereSql}
    `),
    prisma.$queryRaw<Array<{ totalRefundsIssued: string }>>(Prisma.sql`
      SELECT
        COALESCE(SUM(r."totalRefund"), 0)::numeric(14,2)::text AS "totalRefundsIssued"
      FROM returns r
      WHERE ${returnWhereSql}
    `),
    prisma.$queryRaw<
      Array<{ restockedFifoCost: string; damagedFifoCost: string }>
    >(Prisma.sql`
      SELECT
        COALESCE(SUM(CASE WHEN rba.disposition = 'RESTOCK' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "restockedFifoCost",
        COALESCE(SUM(CASE WHEN rba.disposition = 'DAMAGED' THEN rba.quantity * rba."unitCost" ELSE 0 END), 0)::numeric(14,2)::text AS "damagedFifoCost"
      FROM return_batch_allocations rba
      INNER JOIN return_items ri ON ri.id = rba."returnItemId" AND ri."shopId" = rba."shopId"
      INNER JOIN returns r ON r.id = ri."returnId" AND r."shopId" = ri."shopId"
      WHERE ${itemWhereSql}
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        productName: string;
        sku: string;
        returnCount: number;
        returnedUnits: number;
        restockedUnits: number;
        damagedUnits: number;
        returnValue: string;
      }>
    >(Prisma.sql`
      SELECT
        p.id AS "productId",
        p.name AS "productName",
        p.sku,
        COUNT(DISTINCT r.id)::int AS "returnCount",
        COALESCE(SUM(ri.quantity), 0)::int AS "returnedUnits",
        COALESCE(SUM(CASE WHEN ri.disposition = 'RESTOCK' THEN ri.quantity ELSE 0 END), 0)::int AS "restockedUnits",
        COALESCE(SUM(CASE WHEN ri.disposition = 'DAMAGED' THEN ri.quantity ELSE 0 END), 0)::int AS "damagedUnits",
        COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2)::text AS "returnValue"
      FROM returns r
      INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
      INNER JOIN products p ON p.id = ri."productId" AND p."shopId" = ri."shopId"
      WHERE ${itemWhereSql}
      GROUP BY p.id, p.name, p.sku
      ORDER BY "returnedUnits" DESC, "returnValue" DESC, p.name ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        returnCount: number;
        returnedUnits: number;
        returnValue: string;
        refundsIssued: string;
      }>
    >(Prisma.sql`
      WITH ret_items_day AS (
        SELECT
          r.id AS "returnId",
          TO_CHAR(r."returnDate" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS period,
          COALESCE(SUM(ri.quantity), 0)::int AS units,
          COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2) AS val
        FROM returns r
        INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
        WHERE ${itemWhereSql}
        GROUP BY r.id, period
      )
      SELECT
        rid.period,
        COUNT(*)::int AS "returnCount",
        COALESCE(SUM(rid.units), 0)::int AS "returnedUnits",
        COALESCE(SUM(rid.val), 0)::numeric(14,2)::text AS "returnValue",
        COALESCE(SUM(r."totalRefund"), 0)::numeric(14,2)::text AS "refundsIssued"
      FROM ret_items_day rid
      INNER JOIN returns r ON r.id = rid."returnId"
      GROUP BY rid.period
      ORDER BY rid.period ASC
    `),
    prisma.$queryRaw<
      Array<{
        period: string;
        returnCount: number;
        returnedUnits: number;
        returnValue: string;
        refundsIssued: string;
      }>
    >(Prisma.sql`
      WITH ret_items_month AS (
        SELECT
          r.id AS "returnId",
          TO_CHAR(r."returnDate" AT TIME ZONE 'UTC', 'YYYY-MM') AS period,
          COALESCE(SUM(ri.quantity), 0)::int AS units,
          COALESCE(SUM(ri.quantity * ri."unitPrice"), 0)::numeric(14,2) AS val
        FROM returns r
        INNER JOIN return_items ri ON ri."returnId" = r.id AND ri."shopId" = r."shopId"
        WHERE ${itemWhereSql}
        GROUP BY r.id, period
      )
      SELECT
        rim.period,
        COUNT(*)::int AS "returnCount",
        COALESCE(SUM(rim.units), 0)::int AS "returnedUnits",
        COALESCE(SUM(rim.val), 0)::numeric(14,2)::text AS "returnValue",
        COALESCE(SUM(r."totalRefund"), 0)::numeric(14,2)::text AS "refundsIssued"
      FROM ret_items_month rim
      INNER JOIN returns r ON r.id = rim."returnId"
      GROUP BY rim.period
      ORDER BY rim.period ASC
    `),
  ]);

  const sRow = itemSummaryRows[0];
  const fRow = fifoAllocRows[0];
  const hasItemFilter = Boolean(query.productId || query.disposition);

  const productsFormatted = byProductRows.map((r) => ({
    productId: r.productId,
    productName: r.productName,
    sku: r.sku,
    returnCount: r.returnCount,
    returnedUnits: r.returnedUnits,
    restockedUnits: r.restockedUnits,
    damagedUnits: r.damagedUnits,
    returnValue: toMoney(r.returnValue),
  }));

  const skip = (query.page - 1) * query.limit;

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      productId: query.productId ?? null,
      disposition: query.disposition ?? null,
      status: query.status ?? null,
    },
    summary: {
      totalReturnTransactions: sRow?.returnTransactionsCount ?? 0,
      totalReturnedUnits: sRow?.totalReturnedUnits ?? 0,
      totalReturnValue: toMoney(sRow?.totalReturnValue),
      totalRefundsIssued: toMoney(refundSummaryRows[0]?.totalRefundsIssued),
      restockedQuantity: sRow?.restockedQuantity ?? 0,
      restockedFifoCost: toMoney(fRow?.restockedFifoCost),
      damagedQuantity: sRow?.damagedQuantity ?? 0,
      damagedFifoCost: toMoney(fRow?.damagedFifoCost),
      refundScopeNote: hasItemFilter
        ? 'totalRefundsIssued reflects Return.totalRefund across matching return transactions (refunds are settled at the Return/Sale level rather than per product line)'
        : 'totalRefundsIssued reflects actual capped monetary refunds issued across matching returns, computed independently of totalReturnValue',
    },
    dispositionBreakdown: [
      {
        disposition: ReturnDisposition.RESTOCK,
        quantity: sRow?.restockedQuantity ?? 0,
        returnValue: toMoney(sRow?.restockedReturnValue),
        fifoCost: toMoney(fRow?.restockedFifoCost),
      },
      {
        disposition: ReturnDisposition.DAMAGED,
        quantity: sRow?.damagedQuantity ?? 0,
        returnValue: toMoney(sRow?.damagedReturnValue),
        fifoCost: toMoney(fRow?.damagedFifoCost),
      },
    ],
    mostReturnedProducts: productsFormatted.slice(0, 10),
    returnsByProduct: productsFormatted.slice(skip, skip + query.limit),
    pagination: buildPagination(query.page, query.limit, productsFormatted.length),
    returnsByDay: byDayRows.map((r) => ({
      date: r.period,
      returnCount: r.returnCount,
      returnedUnits: r.returnedUnits,
      returnValue: toMoney(r.returnValue),
      refundsIssued: toMoney(r.refundsIssued),
    })),
    returnsByMonth: byMonthRows.map((r) => ({
      month: r.period,
      returnCount: r.returnCount,
      returnedUnits: r.returnedUnits,
      returnValue: toMoney(r.returnValue),
      refundsIssued: toMoney(r.refundsIssued),
    })),
  };
}

// ============================================================================
// 8. Stock Alert Report
// ============================================================================

export async function getStockAlertReport(
  shopId: string,
  query: StockAlertReportQuery
) {
  await verifyOptionalFilterOwnership(shopId, { productId: query.productId });

  const bounds = buildDateRange(query.startDate, query.endDate);
  const conds: Prisma.Sql[] = [Prisma.sql`sa."shopId" = ${shopId}::uuid`];
  pushSqlDateConditions(conds, Prisma.sql`sa."createdAt"`, bounds);
  if (query.alertType) {
    conds.push(Prisma.sql`sa."alertType"::text = ${query.alertType}`);
  }
  if (query.status) {
    conds.push(Prisma.sql`sa.status::text = ${query.status}`);
  }
  if (query.productId) {
    conds.push(Prisma.sql`sa."productId" = ${query.productId}::uuid`);
  }
  const whereSql = Prisma.join(conds, ' AND ');

  const prismaWhere: Prisma.StockAlertWhereInput = {
    shopId,
    ...(query.alertType ? { alertType: query.alertType } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.productId ? { productId: query.productId } : {}),
    ...(buildPrismaDateFilter(bounds)
      ? { createdAt: buildPrismaDateFilter(bounds) }
      : {}),
  };

  const skip = (query.page - 1) * query.limit;

  const [
    summaryRows,
    frequentProductRows,
    historyByDateRows,
    totalCount,
    alertRows,
  ] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        totalAlerts: number;
        activeAlerts: number;
        acknowledgedAlerts: number;
        resolvedAlerts: number;
        lowStockAlerts: number;
        outOfStockAlerts: number;
      }>
    >(Prisma.sql`
      SELECT
        COUNT(*)::int AS "totalAlerts",
        COUNT(*) FILTER (WHERE sa.status = 'ACTIVE')::int AS "activeAlerts",
        COUNT(*) FILTER (WHERE sa.status = 'ACKNOWLEDGED')::int AS "acknowledgedAlerts",
        COUNT(*) FILTER (WHERE sa.status = 'RESOLVED')::int AS "resolvedAlerts",
        COUNT(*) FILTER (WHERE sa."alertType" = 'LOW_STOCK')::int AS "lowStockAlerts",
        COUNT(*) FILTER (WHERE sa."alertType" = 'OUT_OF_STOCK')::int AS "outOfStockAlerts"
      FROM stock_alerts sa
      WHERE ${whereSql}
    `),
    prisma.$queryRaw<
      Array<{
        productId: string;
        productName: string;
        sku: string;
        currentQuantity: number;
        minimumStock: number;
        totalAlerts: number;
        activeCount: number;
        acknowledgedCount: number;
        resolvedCount: number;
        lowStockCount: number;
        outOfStockCount: number;
      }>
    >(Prisma.sql`
      SELECT
        p.id AS "productId",
        p.name AS "productName",
        p.sku,
        COALESCE(i.quantity, 0)::int AS "currentQuantity",
        p."minimumStock"::int AS "minimumStock",
        COUNT(sa.id)::int AS "totalAlerts",
        COUNT(*) FILTER (WHERE sa.status = 'ACTIVE')::int AS "activeCount",
        COUNT(*) FILTER (WHERE sa.status = 'ACKNOWLEDGED')::int AS "acknowledgedCount",
        COUNT(*) FILTER (WHERE sa.status = 'RESOLVED')::int AS "resolvedCount",
        COUNT(*) FILTER (WHERE sa."alertType" = 'LOW_STOCK')::int AS "lowStockCount",
        COUNT(*) FILTER (WHERE sa."alertType" = 'OUT_OF_STOCK')::int AS "outOfStockCount"
      FROM stock_alerts sa
      INNER JOIN products p ON p.id = sa."productId" AND p."shopId" = sa."shopId"
      LEFT JOIN inventories i ON i."productId" = p.id AND i."shopId" = p."shopId"
      WHERE ${whereSql}
      GROUP BY p.id, p.name, p.sku, i.quantity, p."minimumStock"
      ORDER BY "totalAlerts" DESC, p.name ASC
      LIMIT 10
    `),
    prisma.$queryRaw<
      Array<{
        date: string;
        createdCount: number;
        lowStockCreated: number;
        outOfStockCreated: number;
        resolvedCount: number;
      }>
    >(Prisma.sql`
      SELECT
        TO_CHAR(sa."createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS date,
        COUNT(*)::int AS "createdCount",
        COUNT(*) FILTER (WHERE sa."alertType" = 'LOW_STOCK')::int AS "lowStockCreated",
        COUNT(*) FILTER (WHERE sa."alertType" = 'OUT_OF_STOCK')::int AS "outOfStockCreated",
        COUNT(*) FILTER (WHERE sa.status = 'RESOLVED')::int AS "resolvedCount"
      FROM stock_alerts sa
      WHERE ${whereSql}
      GROUP BY date
      ORDER BY date ASC
    `),
    prisma.stockAlert.count({ where: prismaWhere }),
    prisma.stockAlert.findMany({
      where: prismaWhere,
      select: {
        id: true,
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
            minimumStock: true,
            inventory: { select: { quantity: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take: query.limit,
    }),
  ]);

  const s = summaryRows[0];

  return {
    filters: {
      startDate: query.startDate ?? null,
      endDate: query.endDate ?? null,
      alertType: query.alertType ?? null,
      status: query.status ?? null,
      productId: query.productId ?? null,
    },
    summary: {
      totalAlertsCount: s?.totalAlerts ?? 0,
      activeAlertsCount: s?.activeAlerts ?? 0,
      acknowledgedAlertsCount: s?.acknowledgedAlerts ?? 0,
      resolvedAlertsCount: s?.resolvedAlerts ?? 0,
      lowStockAlertsCount: s?.lowStockAlerts ?? 0,
      outOfStockAlertsCount: s?.outOfStockAlerts ?? 0,
    },
    mostFrequentlyAlertedProducts: frequentProductRows,
    alertHistoryByDate: historyByDateRows,
    alerts: alertRows.map((a) => ({
      id: a.id,
      productId: a.productId,
      productName: a.product.name,
      sku: a.product.sku,
      alertType: a.alertType,
      status: a.status,
      message: a.message,
      quantityAtAlert: a.quantityAtAlert,
      minimumStockAtAlert: a.minimumStockAtAlert,
      currentQuantity: a.product.inventory?.quantity ?? 0,
      minimumStock: a.product.minimumStock,
      acknowledgedAt: a.acknowledgedAt,
      resolvedAt: a.resolvedAt,
      createdAt: a.createdAt,
    })),
    pagination: buildPagination(query.page, query.limit, totalCount),
  };
}
