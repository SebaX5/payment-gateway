import { z } from 'zod';

// Request schemas
export const CreatePaymentBodySchema = z.object({
  amount: z.string().regex(/^\d+$/, 'Amount must be a positive integer string'),
  currency: z.string().min(3).max(10),
  chainId: z.number().int().positive(),
  metadata: z.record(z.unknown()).optional(),
});

export const CreatePaymentHeadersSchema = z.object({
  authorization: z.string().regex(/^Bearer .+$/, 'Authorization must be Bearer token'),
  'idempotency-key': z.string().min(1).max(255),
});

export const GetPaymentParamsSchema = z.object({
  id: z.string().uuid('Payment ID must be a valid UUID'),
});

// Response schemas
export const PaymentViewSchema = z.object({
  id: z.string(),
  merchantId: z.string(),
  amount: z.string(),
  currency: z.string(),
  chainId: z.number(),
  status: z.enum(['pending', 'confirmed', 'expired', 'cancelled']),
  depositAddress: z.string().optional(),
  txHash: z.string().optional(),
  confirmations: z.number().optional(),
  requiredConfirmations: z.number().optional(),
  metadata: z.record(z.unknown()).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
});

export const CreatePaymentResponseSchema = z.object({
  payment: PaymentViewSchema,
  expiresAt: z.string(),
});

// Type exports
export type CreatePaymentBody = z.infer<typeof CreatePaymentBodySchema>;
export type CreatePaymentHeaders = z.infer<typeof CreatePaymentHeadersSchema>;
export type GetPaymentParams = z.infer<typeof GetPaymentParamsSchema>;
export type PaymentView = z.infer<typeof PaymentViewSchema>;
export type CreatePaymentResponse = z.infer<typeof CreatePaymentResponseSchema>;

// JSON Schema conversion helpers (optional)
export function toJsonSchema(zodSchema: z.ZodSchema): Record<string, unknown> {
  // This is a simplified conversion - in production you might want to use
  // a library like zod-to-json-schema for complete conversion
  return {
    type: 'object',
    description: 'Generated from Zod schema',
  };
}