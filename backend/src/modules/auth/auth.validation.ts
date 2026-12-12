import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.');

export const registerSchema = z
  .object({
    shopName: z
      .string()
      .trim()
      .min(2, 'Shop name must be at least 2 characters.')
      .max(150, 'Shop name must not exceed 150 characters.'),
    ownerName: z
      .string()
      .trim()
      .min(2, 'Owner name must be at least 2 characters.')
      .max(150, 'Owner name must not exceed 150 characters.'),
    email: z
      .string()
      .trim()
      .email('Please provide a valid email address.')
      .max(255, 'Email must not exceed 255 characters.')
      .transform((value) => value.toLowerCase()),
    password: strongPasswordSchema,
    phone: z
      .string()
      .trim()
      .min(7, 'Phone number must be at least 7 characters.')
      .max(30, 'Phone number must not exceed 30 characters.'),
    address: z
      .string()
      .trim()
      .max(500, 'Address must not exceed 500 characters.')
      .optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email('Please provide a valid email address.')
      .max(255, 'Email must not exceed 255 characters.')
      .transform((value) => value.toLowerCase()),
    password: z
      .string()
      .min(1, 'Password is required.')
      .max(128, 'Password must not exceed 128 characters.'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
