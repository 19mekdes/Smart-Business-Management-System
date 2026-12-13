import { z } from 'zod';
import { SupplierStatus } from '../../generated/prisma/client';
import { emailSchema } from '../../utils/validation';

const optionalText = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} must not exceed ${maxLen} characters.`)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalEmailSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  emailSchema.nullable().optional()
);

const phoneSchema = z
  .string()
  .trim()
  .min(7, 'Phone number must be at least 7 characters.')
  .max(30, 'Phone number must not exceed 30 characters.');

const optionalPhoneSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  phoneSchema.nullable().optional()
);

export const createSupplierSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Supplier name is required.')
      .max(150, 'Supplier name must not exceed 150 characters.'),
    contactPerson: optionalText(150, 'Contact person'),
    email: optionalEmailSchema,
    phone: phoneSchema,
    alternativePhone: optionalPhoneSchema,
    address: optionalText(500, 'Address'),
    description: optionalText(2000, 'Description'),
  })
  .strict();

export const updateSupplierSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Supplier name cannot be empty.')
      .max(150, 'Supplier name must not exceed 150 characters.')
      .optional(),
    contactPerson: optionalText(150, 'Contact person'),
    email: optionalEmailSchema,
    phone: phoneSchema.optional(),
    alternativePhone: optionalPhoneSchema,
    address: optionalText(500, 'Address'),
    description: optionalText(2000, 'Description'),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided.',
  });

export const updateSupplierStatusSchema = z
  .object({
    status: z.enum([SupplierStatus.ACTIVE, SupplierStatus.INACTIVE], {
      message: 'Status must be either ACTIVE or INACTIVE.',
    }),
  })
  .strict();

export const listSuppliersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(150).optional(),
    status: z.enum([SupplierStatus.ACTIVE, SupplierStatus.INACTIVE]).optional(),
    sortBy: z.enum(['name', 'createdAt']).default('createdAt'),
    order: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;
export type UpdateSupplierStatusInput = z.infer<typeof updateSupplierStatusSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;
