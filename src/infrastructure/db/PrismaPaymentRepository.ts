import type { PrismaClient } from '@prisma/client';
import { getPrisma } from './PrismaClient.js';
import type { PaymentRepository } from '../../domain/payment/PaymentPorts.js';
import { Payment } from '../../domain/payment/Payment.js';
import type { PaymentStatus } from '../../domain/payment/PaymentStatus.js';
import { Result, success, failure } from '../../shared/types.js';
import { NotFoundError, ConflictError, ValidationError, wrapUnknown } from '../../shared/errors.js';
import { toDomain, toRow, createOutboxEvent } from './mappers.js';

/**
 * Prisma implementation of PaymentRepository with transactional Outbox pattern
 */
export class PrismaPaymentRepository implements PaymentRepository {
  private readonly prisma: PrismaClient;

  constructor() {
    this.prisma = getPrisma();
  }

  /**
   * Find payment by ID
   * @param id Payment ID
   * @returns Result with Payment or NotFoundError
   */
  async findById(id: string): Promise<Result<Payment, NotFoundError>> {
    try {
      const row = await this.prisma.payment.findUnique({
        where: { id }
      });

      if (!row) {
        return failure(new NotFoundError(`Payment not found: ${id}`));
      }

      const domainResult = toDomain(row);
      if (!domainResult.success) {
        return failure(new ValidationError(`Invalid payment data for ID ${id}: ${domainResult.error.message}`));
      }

      return success(domainResult.data);
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to find payment by ID: ${id}`));
    }
  }

  /**
   * Find payment by deposit address
   * @param address Deposit address
   * @returns Result with Payment or NotFoundError
   */
  async findByDepositAddress(address: string): Promise<Result<Payment, NotFoundError>> {
    try {
      const row = await this.prisma.payment.findFirst({
        where: { depositAddress: address }
      });

      if (!row) {
        return failure(new NotFoundError(`Payment not found for address: ${address}`));
      }

      const domainResult = toDomain(row);
      if (!domainResult.success) {
        return failure(new ValidationError(`Invalid payment data for address ${address}: ${domainResult.error.message}`));
      }

      return success(domainResult.data);
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to find payment by address: ${address}`));
    }
  }

  /**
   * Save payment with transactional Outbox pattern
   * @param payment Payment to save
   * @param options Save options including expected status
   * @returns Result with void or error
   */
  async save(
    payment: Payment, 
    options: { expectedStatus?: PaymentStatus } = {}
  ): Promise<Result<void, ConflictError | ValidationError>> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const paymentData = toRow(payment);
        let previousStatus: PaymentStatus | null = null;
        let isNewPayment = false;

        // Check existing payment
        const existing = await tx.payment.findUnique({
          where: { id: payment.id },
          select: { status: true }
        });

        if (existing) {
          previousStatus = existing.status as PaymentStatus;
          
          // Validate expected status if provided
          if (options.expectedStatus && previousStatus !== options.expectedStatus) {
            return failure(new ConflictError(
              `Payment ${payment.id} status conflict: expected ${options.expectedStatus}, found ${previousStatus}`
            ));
          }
        } else {
          isNewPayment = true;
        }

        // Upsert payment
        await tx.payment.upsert({
          where: { id: payment.id },
          update: paymentData,
          create: paymentData
        });

        // Generate outbox events based on status transitions
        const currentStatus = payment.status;
        const outboxEvents = this.generateOutboxEvents(
          payment, 
          previousStatus, 
          currentStatus, 
          isNewPayment
        );

        // Insert outbox events
        if (outboxEvents.length > 0) {
          await tx.outboxEvent.createMany({
            data: outboxEvents
          });
        }

        return success(undefined);
      });
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to save payment: ${payment.id}`));
    }
  }

  /**
   * Find pending payments that have expired
   * @param now Current timestamp
   * @param limit Maximum number of results
   * @returns Result with array of expired payments
   */
  async findPendingExpired(now: Date, limit: number): Promise<Result<Payment[], ValidationError>> {
    try {
      const rows = await this.prisma.payment.findMany({
        where: {
          status: { in: ['PENDING', 'OBSERVED'] },
          expiresAt: { lte: now }
        },
        orderBy: { expiresAt: 'asc' },
        take: limit
      });

      const payments: Payment[] = [];
      for (const row of rows) {
        const domainResult = toDomain(row);
        if (!domainResult.success) {
          return failure(new ValidationError(`Invalid expired payment data: ${domainResult.error.message}`));
        }
        payments.push(domainResult.data);
      }

      return success(payments);
    } catch (error) {
      return failure(wrapUnknown(error, 'Failed to find pending expired payments'));
    }
  }

  /**
   * Generate outbox events based on payment status transitions
   */
  private generateOutboxEvents(
    payment: Payment,
    previousStatus: PaymentStatus | null,
    currentStatus: PaymentStatus,
    isNewPayment: boolean
  ): Array<{ type: string; payload: any; attempts: number; nextRunAt: Date; createdAt: Date }> {
    const events: Array<{ type: string; payload: any; attempts: number; nextRunAt: Date; createdAt: Date }> = [];
    const now = new Date();

    if (isNewPayment && currentStatus === 'PENDING') {
      events.push(createOutboxEvent('payment.created', {
        paymentId: payment.id,
        merchantId: payment.merchantId,
        chainId: payment.chainId,
        token: payment.token,
        amount: payment.amount.toString(),
        decimals: payment.decimals,
        depositAddress: payment.depositAddress,
        expiresAt: payment.expiresAt.toISOString()
      }, now));
    }

    if (previousStatus === 'PENDING' && currentStatus === 'OBSERVED') {
      events.push(createOutboxEvent('payment.observed', {
        paymentId: payment.id,
        txHash: payment.txHash,
        token: payment.token,
        decimals: payment.decimals
      }, now));
    }

    if (currentStatus === 'CONFIRMED' && previousStatus !== 'CONFIRMED') {
      events.push(createOutboxEvent('payment.confirmed', {
        paymentId: payment.id,
        txHash: payment.txHash,
        confirmations: payment.confirmations,
        requiredConf: payment.requiredConfirmations
      }, now));
    }

    if (currentStatus === 'EXPIRED' && previousStatus !== 'EXPIRED') {
      events.push(createOutboxEvent('payment.expired', {
        paymentId: payment.id
      }, now));
    }

    if (currentStatus === 'CANCELED' && previousStatus !== 'CANCELED') {
      events.push(createOutboxEvent('payment.canceled', {
        paymentId: payment.id
      }, now));
    }

    return events;
  }
}