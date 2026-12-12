import { prisma } from '../../config/database';
import type { Prisma } from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type {
  CreateCategoryInput,
  ListCategoriesQuery,
  UpdateCategoryInput,
} from './category.validation';

export interface CategoryDto {
  id: string;
  shopId: string;
  name: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedCategoriesResult {
  categories: CategoryDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const CATEGORY_SELECT = {
  id: true,
  shopId: true,
  name: true,
  description: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function ensureUniqueCategoryName(
  shopId: string,
  name: string,
  excludeCategoryId?: string
): Promise<void> {
  const existing = await prisma.category.findFirst({
    where: {
      shopId,
      name: {
        equals: name,
        mode: 'insensitive',
      },
      ...(excludeCategoryId ? { NOT: { id: excludeCategoryId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'A category with this name already exists in your shop.');
  }
}

export async function createCategory(
  shopId: string,
  actorUserId: string,
  input: CreateCategoryInput
): Promise<CategoryDto> {
  await ensureUniqueCategoryName(shopId, input.name);

  return prisma.$transaction(async (tx) => {
    const category = await tx.category.create({
      data: {
        shopId,
        name: input.name,
        description: input.description || null,
      },
      select: CATEGORY_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'CATEGORY_CREATED',
        entity: 'Category',
        entityId: category.id,
        description: `Created category "${category.name}".`,
      },
    });

    return category;
  });
}

export async function listCategories(
  shopId: string,
  query: ListCategoriesQuery
): Promise<PaginatedCategoriesResult> {
  const where: Prisma.CategoryWhereInput = {
    shopId,
  };

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { description: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [categories, total] = await Promise.all([
    prisma.category.findMany({
      where,
      select: CATEGORY_SELECT,
      orderBy: { name: 'asc' },
      skip,
      take: query.limit,
    }),
    prisma.category.count({ where }),
  ]);

  return {
    categories,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getCategoryById(
  shopId: string,
  categoryId: string
): Promise<CategoryDto> {
  const category = await prisma.category.findFirst({
    where: {
      id: categoryId,
      shopId,
    },
    select: CATEGORY_SELECT,
  });

  if (!category) {
    throw new AppError(404, 'Category not found.');
  }

  return category;
}

export async function updateCategory(
  shopId: string,
  actorUserId: string,
  categoryId: string,
  input: UpdateCategoryInput
): Promise<CategoryDto> {
  const existing = await prisma.category.findFirst({
    where: {
      id: categoryId,
      shopId,
    },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw new AppError(404, 'Category not found.');
  }

  if (input.name !== undefined) {
    await ensureUniqueCategoryName(shopId, input.name, categoryId);
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.category.update({
      where: {
        id_shopId: {
          id: categoryId,
          shopId,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
      },
      select: CATEGORY_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'CATEGORY_UPDATED',
        entity: 'Category',
        entityId: updated.id,
        description: `Updated category "${updated.name}".`,
      },
    });

    return updated;
  });
}

export async function deleteCategory(
  shopId: string,
  actorUserId: string,
  categoryId: string
): Promise<void> {
  const existing = await prisma.category.findFirst({
    where: {
      id: categoryId,
      shopId,
    },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw new AppError(404, 'Category not found.');
  }

  const associatedProductsCount = await prisma.product.count({
    where: {
      categoryId,
      shopId,
    },
  });

  if (associatedProductsCount > 0) {
    throw new AppError(
      409,
      'Cannot delete category because products are associated with it.'
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.category.delete({
      where: {
        id_shopId: {
          id: categoryId,
          shopId,
        },
      },
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'CATEGORY_DELETED',
        entity: 'Category',
        entityId: categoryId,
        description: `Deleted category "${existing.name}".`,
      },
    });
  });
}
