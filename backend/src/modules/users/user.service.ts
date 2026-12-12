import { prisma } from '../../config/database';
import { Prisma, UserRole, UserStatus } from '../../generated/prisma/client';
import { AppError } from '../../middlewares/error.middleware';
import { hashPassword } from '../../utils/password';
import type { SafeUserInfo } from '../auth/auth.types';
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateEmployeeInput,
} from './user.validation';

const SAFE_USER_SELECT = {
  id: true,
  shopId: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface PaginatedEmployeesResult {
  employees: SafeUserInfo[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function createEmployee(
  shopId: string,
  actorUserId: string,
  input: CreateEmployeeInput
): Promise<SafeUserInfo> {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new AppError(409, 'A user with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const employee = await tx.user.create({
      data: {
        shopId,
        fullName: input.fullName,
        email: input.email,
        password: passwordHash,
        phone: input.phone || null,
        role: input.role,
        status: UserStatus.ACTIVE,
      },
      select: SAFE_USER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'EMPLOYEE_CREATED',
        entity: 'User',
        entityId: employee.id,
        description: `Created ${employee.role} employee "${employee.email}".`,
      },
    });

    return employee;
  });
}

export async function listEmployees(
  shopId: string,
  query: ListEmployeesQuery
): Promise<PaginatedEmployeesResult> {
  const where: Prisma.UserWhereInput = {
    shopId,
  };

  if (query.role) {
    where.role = query.role;
  }

  if (query.status) {
    where.status = query.status;
  }

  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const skip = (query.page - 1) * query.limit;

  const [employees, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: SAFE_USER_SELECT,
      orderBy: { createdAt: 'desc' },
      skip,
      take: query.limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    employees,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getEmployeeById(
  shopId: string,
  employeeId: string
): Promise<SafeUserInfo> {
  const employee = await prisma.user.findFirst({
    where: {
      id: employeeId,
      shopId,
    },
    select: SAFE_USER_SELECT,
  });

  if (!employee) {
    throw new AppError(404, 'Employee not found.');
  }

  return employee;
}

export async function updateEmployee(
  shopId: string,
  actorUserId: string,
  employeeId: string,
  input: UpdateEmployeeInput
): Promise<SafeUserInfo> {
  if (employeeId === actorUserId) {
    throw new AppError(
      403,
      'You cannot modify your own account through the employee management endpoint.'
    );
  }

  const existingEmployee = await prisma.user.findFirst({
    where: {
      id: employeeId,
      shopId,
    },
    select: {
      id: true,
      email: true,
      role: true,
    },
  });

  if (!existingEmployee) {
    throw new AppError(404, 'Employee not found.');
  }

  if (existingEmployee.role === UserRole.OWNER) {
    throw new AppError(403, 'Shop owner account cannot be modified through this endpoint.');
  }

  if (input.email && input.email !== existingEmployee.email) {
    const emailTaken = await prisma.user.findFirst({
      where: {
        email: input.email,
        NOT: { id: employeeId },
      },
      select: { id: true },
    });

    if (emailTaken) {
      throw new AppError(409, 'A user with this email already exists.');
    }
  }

  return prisma.$transaction(async (tx) => {
    const updatedEmployee = await tx.user.update({
      where: {
        id_shopId: {
          id: employeeId,
          shopId,
        },
      },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
      },
      select: SAFE_USER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: 'EMPLOYEE_UPDATED',
        entity: 'User',
        entityId: updatedEmployee.id,
        description: `Updated employee "${updatedEmployee.email}" (${updatedEmployee.role}).`,
      },
    });

    return updatedEmployee;
  });
}

export async function updateEmployeeStatus(
  shopId: string,
  actorUserId: string,
  employeeId: string,
  status: UserStatus
): Promise<SafeUserInfo> {
  if (employeeId === actorUserId) {
    throw new AppError(403, 'You cannot change the status of your own account.');
  }

  const existingEmployee = await prisma.user.findFirst({
    where: {
      id: employeeId,
      shopId,
    },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
    },
  });

  if (!existingEmployee) {
    throw new AppError(404, 'Employee not found.');
  }

  if (existingEmployee.role === UserRole.OWNER) {
    throw new AppError(403, 'Shop owner status cannot be changed through this endpoint.');
  }

  return prisma.$transaction(async (tx) => {
    const updatedEmployee = await tx.user.update({
      where: {
        id_shopId: {
          id: employeeId,
          shopId,
        },
      },
      data: { status },
      select: SAFE_USER_SELECT,
    });

    await tx.auditLog.create({
      data: {
        shopId,
        userId: actorUserId,
        action: status === UserStatus.ACTIVE ? 'EMPLOYEE_ACTIVATED' : 'EMPLOYEE_DEACTIVATED',
        entity: 'User',
        entityId: updatedEmployee.id,
        description: `Set status of "${updatedEmployee.email}" to ${status}.`,
      },
    });

    return updatedEmployee;
  });
}
