import type { JobQueue } from '../../domain/payment/PaymentPorts.js';
import type { DomainEvent } from '../../domain/payment/index.js';
import { Result, success, failure } from '../../shared/types.js';
import { ValidationError, wrapUnknown } from '../../shared/errors.js';
import { addObserve, addConfirm, addWebhook, getQueues } from './bullmq.js';
import type { ObserveDepositJob, ConfirmPaymentJob, WebhookJob } from './types.js';

/**
 * Adaptador BullMQ que implementa el puerto JobQueue del dominio
 */
export class BullMqJobQueue implements JobQueue {
  constructor(
    private readonly queues: ReturnType<typeof getQueues>
  ) {
    if (!queues) {
      throw new ValidationError('queues parameter is required');
    }
  }

  /**
   * Encola un job para observar depósitos de un pago
   * @param paymentId ID del pago
   * @returns Resultado de la operación
   */
  async enqueueObserveDeposit(paymentId: string): Promise<Result<void, Error>> {
    try {
      if (!paymentId?.trim()) {
        return failure(new ValidationError('paymentId is required and cannot be empty'));
      }

      await addObserve(paymentId.trim());
      return success(undefined);
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to enqueue observe deposit for payment ${paymentId}`));
    }
  }

  /**
   * Encola un job para confirmar un pago
   * @param paymentId ID del pago
   * @param txHash Hash de la transacción
   * @returns Resultado de la operación
   */
  async enqueueConfirmPayment(paymentId: string, txHash: string): Promise<Result<void, Error>> {
    try {
      if (!paymentId?.trim()) {
        return failure(new ValidationError('paymentId is required and cannot be empty'));
      }
      if (!txHash?.trim()) {
        return failure(new ValidationError('txHash is required and cannot be empty'));
      }

      await addConfirm(paymentId.trim(), txHash.trim());
      return success(undefined);
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to enqueue confirm payment for ${paymentId}, tx ${txHash}`));
    }
  }

  /**
   * Encola un job para despachar webhook
   * @param event Evento de dominio
   * @returns Resultado de la operación
   */
  async enqueueWebhook(event: DomainEvent): Promise<Result<void, Error>> {
    try {
      if (!event) {
        return failure(new ValidationError('event is required'));
      }
      if (!event.id?.trim()) {
        return failure(new ValidationError('event.id is required and cannot be empty'));
      }
      if (!event.type?.trim()) {
        return failure(new ValidationError('event.type is required and cannot be empty'));
      }

      await addWebhook(event);
      return success(undefined);
    } catch (error) {
      return failure(wrapUnknown(error, `Failed to enqueue webhook for event ${event?.id || 'unknown'}`));
    }
  }
}