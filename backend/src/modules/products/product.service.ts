import { prisma } from '../../config/database';
import { Prisma, ProductStatus } from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { syncStockAlertsForProducts } from '../alerts/alert.service';
import type {
  CreateProductInput,
  ListProductsQuery,
  UpdateProductInput,
} from './product.validation';

export interface ProductDto {
  id: string;
  shopId: string;
  categoryId: string;
  category: {
    id: string;
    name: string;
  };
  name: string;
  sku: string;
  barcode: string | null;
  description: string | null;
  unit: string;
  purchasePrice: number;
  sellingPrice: number;
  minimumStock: number;
  status: ProductStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedProductsResult {
  products: ProductDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const PRODUCT_SELECT = {
  id: true,
  shopId: true,
  categoryId: true,
  category: {
    select: {
      id: true,
      name: true,
    },
  },
  name: true,
  sku: true,
  barcode: true,
  description: true,
  unit: true,
  purchasePrice: true,
  sellingPrice: true,
  minimumStock: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

type SelectedProduct = Prisma.ProductGetPayload<{ select: typeof PRODUCT_SELECT }>;

function toProductDto(row: SelectedProduct): ProductDto {
  return {
    id: row.id,
    shopId: row.shopId,
    categoryId: row.categoryId,
    category: row.category,
    name: row.name,
    sku: row.sku,
    barcode: row.barcode,
    description: row.description,
    unit: row.unit,
    purchasePrice: Number(row.purchasePrice.toFixed(2)),
    sellingPrice: Number(row.sellingPrice.toFixed(2)),
    minimumStock: row.minimumStock,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function ensureCategoryBelongsToShop(shopId: string, categoryId: string): Promise<void> {
  const category = await prisma.category.findFirst({
    where: {
      id: categoryId,
      shopId,
    },
    select: { id: true },
  });

  if (!category) {
    throw new AppError(404, 'Category not found in your shop.');
  }
}

async function ensureUniqueSku(
  shopId: string,
  sku: string,
  excludeProductId?: string
): Promise<void> {
  const existing = await prisma.product.findFirst({
    where: {
      shopId,
      sku: {
        equals: sku,
        mode: 'insensitive',
      },
      ...(excludeProductId ? { NOT: { id: excludeProductId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'A product with this SKU already exists in your shop.');
  }
}

export async function createProduct(
  shopId: string,
  actorUserId: string,
  input: CreateProductInput
): Promise<ProductDto> {
  await Promise.all([
    ensureCategoryBelongsToShop(shopId, input.categoryId),
    ensureUniqueSku(shopId, input.sku),
  ]);

  const created = await prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        shopId,
        categoryId: input.categoryId,
        name: input.name,
        sku: input.sku,
        barcode: input.barcode ?? null,
        description: input.description ?? null,
        unit: input.unit,
        purchasePrice: input.purchasePrice.toFixed(2),
        sellingPrice: input.sellingPrice.toFixed(2),
        minimumStock: input.minimumStock,
        status: input.status,
      },
      select: PRODUCT_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PRODUCT_CREATED',
        entity: 'Product',
        entityId: product.id,
        description: `Created product "${product.name}" (SKU: ${product.sku}).`,
      },
    });

    return product;
  });

  return toProductDto(created);
}

export async function listProducts(
  shopId: string,
  query: ListProductsQuery
): Promise<PaginatedProductsResult> {
  const where: Prisma.ProductWhereInput = {
    shopId,
  };

  if (query.categoryId) {
    where.categoryId = query.categoryId;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { sku: { contains: query.search, mode: 'insensitive' } },
      { barcode: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [rows, total] = await Promise.all([
    prisma.product.findMany({
      where,
      select: PRODUCT_SELECT,
      orderBy: { [query.sortBy]: query.order },
      skip,
      take: query.limit,
    }),
    prisma.product.count({ where }),
  ]);

  return {
    products: rows.map(toProductDto),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getProductById(
  shopId: string,
  productId: string
): Promise<ProductDto> {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: PRODUCT_SELECT,
  });

  if (!product) {
    throw new AppError(404, 'Product not found.');
  }

  return toProductDto(product);
}

export async function updateProduct(
  shopId: string,
  actorUserId: string,
  productId: string,
  input: UpdateProductInput
): Promise<ProductDto> {
  const existing = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, 'Product not found.');
  }

  const checks: Promise<void>[] = [];
  if (input.categoryId !== undefined) {
    checks.push(ensureCategoryBelongsToShop(shopId, input.categoryId));
  }
  if (input.sku !== undefined) {
    checks.push(ensureUniqueSku(shopId, input.sku, productId));
  }
  if (checks.length > 0) {
    await Promise.all(checks);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: {
        id_shopId: {
          id: productId,
          shopId,
        },
      },
      data: {
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.sku !== undefined ? { sku: input.sku } : {}),
        ...(input.barcode !== undefined ? { barcode: input.barcode } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.unit !== undefined ? { unit: input.unit } : {}),
        ...(input.purchasePrice !== undefined
          ? { purchasePrice: input.purchasePrice.toFixed(2) }
          : {}),
        ...(input.sellingPrice !== undefined
          ? { sellingPrice: input.sellingPrice.toFixed(2) }
          : {}),
        ...(input.minimumStock !== undefined ? { minimumStock: input.minimumStock } : {}),
      },
      select: PRODUCT_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PRODUCT_UPDATED',
        entity: 'Product',
        entityId: product.id,
        description: `Updated product "${product.name}" (SKU: ${product.sku}).`,
      },
    });

    if (input.minimumStock !== undefined) {
      await tx.$queryRaw(Prisma.sql`
        SELECT id
        FROM inventories
        WHERE "productId" = ${productId}::uuid
          AND "shopId" = ${shopId}::uuid
        FOR UPDATE
      `);
      await syncStockAlertsForProducts(tx, {
        shopId,
        productIds: [productId],
        actorUserId,
      });
    }

    return product;
  });

  return toProductDto(updated);
}

export async function deleteProduct(
  shopId: string,
  actorUserId: string,
  productId: string
): Promise<void> {
  const existing = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: { id: true, name: true, sku: true },
  });

  if (!existing) {
    throw new AppError(404, 'Product not found.');
  }

  const [inventoryCount, purchaseCount, batchCount, saleCount, returnCount] =
    await Promise.all([
      prisma.inventory.count({ where: { productId, shopId } }),
      prisma.purchaseItem.count({ where: { productId, shopId } }),
      prisma.inventoryBatch.count({ where: { productId, shopId } }),
      prisma.saleItem.count({ where: { productId, shopId } }),
      prisma.returnItem.count({ where: { productId, shopId } }),
    ]);

  if (
    inventoryCount > 0 ||
    purchaseCount > 0 ||
    batchCount > 0 ||
    saleCount > 0 ||
    returnCount > 0
  ) {
    throw new AppError(
      409,
      'Cannot delete product because it has existing inventory or transactional records. Deactivate the product instead.'
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.delete({
      where: {
        id_shopId: {
          id: productId,
          shopId,
        },
      },
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'PRODUCT_DELETED',
        entity: 'Product',
        entityId: productId,
        description: `Deleted product "${existing.name}" (SKU: ${existing.sku}).`,
      },
    });
  });
}

export async function updateProductStatus(
  shopId: string,
  actorUserId: string,
  productId: string,
  status: ProductStatus
): Promise<ProductDto> {
  const existing = await prisma.product.findFirst({
    where: {
      id: productId,
      shopId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, 'Product not found.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const product = await tx.product.update({
      where: {
        id_shopId: {
          id: productId,
          shopId,
        },
      },
      data: { status },
      select: PRODUCT_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action:
          status === ProductStatus.ACTIVE ? 'PRODUCT_ACTIVATED' : 'PRODUCT_DEACTIVATED',
        entity: 'Product',
        entityId: product.id,
        description: `Set status of product "${product.name}" (SKU: ${product.sku}) to ${status}.`,
      },
    });

    return product;
  });

  return toProductDto(updated);
}
