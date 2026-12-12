import { z } from 'zod';
import { emailSchema } from '../../utils/validation';

export const updateShopSchema = z
  .object({
    shopName: z
      .string()
      .trim()
      .min(2, 'Shop name must be at least 2 characters.')
      .max(150, 'Shop name must not exceed 150 characters.'),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters.')
      .max(30, 'Phone number must not exceed 30 characters.'),
    address: z
      .string()
      .trim()
      .max(500, 'Address must not exceed 500 characters.')
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateShopInput = z.infer<typeof updateShopSchema>;
