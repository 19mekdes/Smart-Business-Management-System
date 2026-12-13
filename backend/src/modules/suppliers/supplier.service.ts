import { prisma } from '../../config/database';
import { Prisma, SupplierStatus } from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import type {
  CreateSupplierInput,
  ListSuppliersQuery,
  UpdateSupplierInput,
} from './supplier.validation';

export interface SupplierDto {
  id: string;
  shopId: string;
  name: string;
  contactPerson: string | null;
  phone: string;
  alternativePhone: string | null;
  email: string | null;
  address: string | null;
  description: string | null;
  status: SupplierStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedSuppliersResult {
  suppliers: SupplierDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const SUPPLIER_SELECT = {
  id: true,
  shopId: true,
  name: true,
  contactPerson: true,
  phone: true,
  alternativePhone: true,
  email: true,
  address: true,
  description: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function ensureUniqueSupplierName(
  shopId: string,
  name: string,
  excludeSupplierId?: string
): Promise<void> {
  const existing = await prisma.supplier.findFirst({
    where: {
      shopId,
      name: {
        equals: name,
        mode: 'insensitive',
      },
      ...(excludeSupplierId ? { NOT: { id: excludeSupplierId } } : {}),
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(409, 'A supplier with this name already exists in your shop.');
  }
}

export async function createSupplier(
  shopId: string,
  actorUserId: string,
  input: CreateSupplierInput
): Promise<SupplierDto> {
  await ensureUniqueSupplierName(shopId, input.name);

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.create({
      data: {
        shopId,
        name: input.name,
        contactPerson: input.contactPerson ?? null,
        email: input.email ?? null,
        phone: input.phone,
        alternativePhone: input.alternativePhone ?? null,
        address: input.address ?? null,
        description: input.description ?? null,
        status: SupplierStatus.ACTIVE,
      },
      select: SUPPLIER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SUPPLIER_CREATED',
        entity: 'Supplier',
        entityId: supplier.id,
        description: `Created supplier "${supplier.name}" (phone: ${supplier.phone}).`,
      },
    });

    return supplier;
  });
}

export async function listSuppliers(
  shopId: string,
  query: ListSuppliersQuery
): Promise<PaginatedSuppliersResult> {
  const where: Prisma.SupplierWhereInput = {
    shopId,
  };

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { phone: { contains: query.search, mode: 'insensitive' } },
      { alternativePhone: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [suppliers, total] = await Promise.all([
    prisma.supplier.findMany({
      where,
      select: SUPPLIER_SELECT,
      orderBy: { [query.sortBy]: query.order },
      skip,
      take: query.limit,
    }),
    prisma.supplier.count({ where }),
  ]);

  return {
    suppliers,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getSupplierById(
  shopId: string,
  supplierId: string
): Promise<SupplierDto> {
  const supplier = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      shopId,
    },
    select: SUPPLIER_SELECT,
  });

  if (!supplier) {
    throw new AppError(404, 'Supplier not found.');
  }

  return supplier;
}

export async function updateSupplier(
  shopId: string,
  actorUserId: string,
  supplierId: string,
  input: UpdateSupplierInput
): Promise<SupplierDto> {
  const existing = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      shopId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, 'Supplier not found.');
  }

  if (input.name !== undefined) {
    await ensureUniqueSupplierName(shopId, input.name, supplierId);
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: {
        id_shopId: {
          id: supplierId,
          shopId,
        },
      },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.contactPerson !== undefined ? { contactPerson: input.contactPerson } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.alternativePhone !== undefined
          ? { alternativePhone: input.alternativePhone }
          : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
      },
      select: SUPPLIER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SUPPLIER_UPDATED',
        entity: 'Supplier',
        entityId: supplier.id,
        description: `Updated supplier "${supplier.name}".`,
      },
    });

    return supplier;
  });
}

export async function deleteSupplier(
  shopId: string,
  actorUserId: string,
  supplierId: string
): Promise<void> {
  const existing = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      shopId,
    },
    select: { id: true, name: true },
  });

  if (!existing) {
    throw new AppError(404, 'Supplier not found.');
  }

  const purchaseCount = await prisma.purchase.count({
    where: {
      supplierId,
      shopId,
    },
  });

  if (purchaseCount > 0) {
    throw new AppError(
      409,
      'Cannot delete supplier because it is linked to existing purchase records.'
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.supplier.delete({
      where: {
        id_shopId: {
          id: supplierId,
          shopId,
        },
      },
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'SUPPLIER_DELETED',
        entity: 'Supplier',
        entityId: supplierId,
        description: `Deleted supplier "${existing.name}".`,
      },
    });
  });
}

export async function updateSupplierStatus(
  shopId: string,
  actorUserId: string,
  supplierId: string,
  status: SupplierStatus
): Promise<SupplierDto> {
  const existing = await prisma.supplier.findFirst({
    where: {
      id: supplierId,
      shopId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(404, 'Supplier not found.');
  }

  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.update({
      where: {
        id_shopId: {
          id: supplierId,
          shopId,
        },
      },
      data: { status },
      select: SUPPLIER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action:
          status === SupplierStatus.ACTIVE
            ? 'SUPPLIER_ACTIVATED'
            : 'SUPPLIER_DEACTIVATED',
        entity: 'Supplier',
        entityId: supplier.id,
        description: `Set status of supplier "${supplier.name}" to ${status}.`,
      },
    });

    return supplier;
  });
}
