import { z } from 'zod';

const categoryNameSchema = z
  .string()
  .trim()
  .min(1, 'Category name is required.')
  .max(100, 'Category name must not exceed 100 characters.');

const categoryDescriptionSchema = z
  .string()
  .trim()
  .max(1000, 'Description must not exceed 1000 characters.')
  .nullable()
  .optional();

export const createCategorySchema = z
  .object({
    name: categoryNameSchema,
    description: categoryDescriptionSchema,
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: categoryNameSchema.optional(),
    description: categoryDescriptionSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field (name or description) must be provided.',
  });

export const listCategoriesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesQuerySchema>;
