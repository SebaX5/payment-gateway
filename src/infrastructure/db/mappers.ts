import { Payment } from '../../domain/payment/Payment.js';
import type { PaymentStatus } from '../../domain/payment/PaymentStatus.js';
import { Result, success, failure } from '../../shared/types.js';
import { ValidationError } from '../../shared/errors.js';

/**
 * Convert Prisma row to domain Payment entity
 * @param row Prisma payment row
 * @returns Result with Payment or ValidationError
 */
export function toDomain(row: any): Result<Payment, ValidationError> {
  try {
    // Convert decimal string to BigInt
    const amount = BigInt(row.amount.toString());
    
    const payment = Payment.fromPersistence({
      id: row.id,
      merchantId: row.merchantId,
      chainId: row.chainId,
      token: normalizeToken(row.token),
      amount,
      decimals: row.decimals,
      depositAddress: row.depositAddress,
      status: row.status as PaymentStatus,
      txHash: row.txHash || undefined,
      confirmations: row.confirmations,
      requiredConfirmations: row.requiredConf,
      expiresAt: row.expiresAt,
      metadata: row.metadata || undefined,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    });

    if (!payment.success) {
      return failure(new ValidationError(`Invalid payment data: ${payment.error.message}`));
    }

    return success(payment.data);
  } catch (error) {
    return failure(new ValidationError(`Failed to convert payment data: ${error instanceof Error ? error.message : 'Unknown error'}`));
  }
}

/**
 * Convert domain Payment to Prisma row data
 * @param payment Domain payment entity
 * @returns Prisma-compatible row data
 */
export function toRow(payment: Payment): any {
  return {
    id: payment.id,
    merchantId: payment.merchantId,
    chainId: payment.chainId,
    token: normalizeToken(payment.token),
    amount: bigIntToDecimalString(payment.amount),
    decimals: payment.decimals,
    depositAddress: payment.depositAddress,
    status: payment.status,
    txHash: payment.txHash || null,
    confirmations: payment.confirmations,
    requiredConf: payment.requiredConfirmations,
    expiresAt: payment.expiresAt,
    metadata: payment.metadata || null,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt
  };
}

/**
 * Convert BigInt to decimal string for Prisma
 * @param value BigInt value
 * @returns Decimal string
 */
export function bigIntToDecimalString(value: bigint): string {
  return value.toString();
}

/**
 * Convert decimal string to BigInt
 * @param value Decimal string
 * @returns BigInt value
 */
export function decimalStringToBigInt(value: string): bigint {
  return BigInt(value);
}

/**
 * Normalize token symbol or address
 * @param token Token symbol or address
 * @returns Normalized token string
 */
export function normalizeToken(token: string): string {
  const trimmed = token.trim();
  
  // If it looks like an address (starts with 0x and has correct length)
  if (isValidAddress(trimmed)) {
    return trimmed.toLowerCase();
  }
  
  // Otherwise treat as symbol and uppercase
  return trimmed.toUpperCase();
}

/**
 * Basic address validation (hex format with 0x prefix)
 * @param address Address to validate
 * @returns True if valid address format
 */
export function isValidAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}

/**
 * Create outbox event data
 * @param type Event type
 * @param payload Event payload
 * @param createdAt Creation timestamp
 * @returns Outbox event data
 */
export function createOutboxEvent(
  type: string, 
  payload: any, 
  createdAt: Date
): { type: string; payload: any; attempts: number; nextRunAt: Date; createdAt: Date } {
  return {
    type,
    payload: sanitizePayload(payload),
    attempts: 0,
    nextRunAt: createdAt,
    createdAt
  };
}

/**
 * Sanitize payload to remove sensitive data
 * @param payload Raw payload
 * @returns Sanitized payload
 */
function sanitizePayload(payload: any): any {
  if (!payload || typeof payload !== 'object') {
    return payload;
  }

  const sanitized = { ...payload };
  
  // Remove potentially sensitive fields
  delete sanitized.apiKey;
  delete sanitized.privateKey;
  delete sanitized.secret;
  delete sanitized.password;
  
  return sanitized;
}