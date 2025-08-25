import type { DomainEvent } from '../../domain/payment/index.js';

/**
 * Nombres de las colas
 */
export const QUEUE_OBSERVE = 'payments.observe' as const;
export const QUEUE_CONFIRM = 'payments.confirm' as const;
export const QUEUE_WEBHOOK = 'payments.webhook' as const;

/**
 * Datos del job para observar depósitos
 */
export interface ObserveDepositJob {
  paymentId: string;
}

/**
 * Datos del job para confirmar pagos
 */
export interface ConfirmPaymentJob {
  paymentId: string;
  txHash: string;
}

/**
 * Datos del job para webhooks
 */
export interface WebhookJob {
  event: DomainEvent;
}

/**
 * Unión de todos los tipos de job data
 */
export type JobData = ObserveDepositJob | ConfirmPaymentJob | WebhookJob;

/**
 * Genera un jobId determinístico para observar depósitos
 * @param paymentId ID del pago
 * @returns Job ID estable
 */
export function observeJobId(paymentId: string): string {
  if (!paymentId?.trim()) {
    throw new Error('paymentId is required for observe job ID');
  }
  return `observe:${paymentId.trim()}`;
}

/**
 * Genera un jobId determinístico para confirmar pagos
 * @param paymentId ID del pago
 * @param txHash Hash de la transacción
 * @returns Job ID estable
 */
export function confirmJobId(paymentId: string, txHash: string): string {
  if (!paymentId?.trim()) {
    throw new Error('paymentId is required for confirm job ID');
  }
  if (!txHash?.trim()) {
    throw new Error('txHash is required for confirm job ID');
  }
  return `confirm:${paymentId.trim()}:${txHash.trim()}`;
}

/**
 * Genera un jobId determinístico para webhooks
 * @param eventId ID del evento
 * @returns Job ID estable
 */
export function webhookJobId(eventId: string): string {
  if (!eventId?.trim()) {
    throw new Error('eventId is required for webhook job ID');
  }
  return `webhook:${eventId.trim()}`;
}