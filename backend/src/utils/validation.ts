import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must not exceed 128 characters.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.');

export const emailSchema = z
  .string()
  .trim()
  .email('Please provide a valid email address.')
  .max(255, 'Email must not exceed 255 characters.')
  .transform((value) => value.toLowerCase());

export const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid resource ID format.'),
});
