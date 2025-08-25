import { Queue } from 'bullmq';
import type { QueueOptions, JobsOptions } from 'bullmq';
import { Config } from '../../config/index.js';
import { ValidationError, wrapUnknown } from '../../shared/errors.js';
import {
  QUEUE_OBSERVE,
  QUEUE_CONFIRM,
  QUEUE_WEBHOOK,
  observeJobId,
  confirmJobId,
  webhookJobId,
  type ObserveDepositJob,
  type ConfirmPaymentJob,
  type WebhookJob
} from './types.js';
import type { DomainEvent } from '../../domain/payment/index.js';

/**
 * Configuración de conexión Redis
 */
const redisConnection = {
  host: new URL(Config.redisUrl).hostname,
  port: parseInt(new URL(Config.redisUrl).port) || 6379,
  password: new URL(Config.redisUrl).password || undefined,
  db: 0,
  maxRetriesPerRequest: 3,
  retryDelayOnFailover: 100,
  lazyConnect: true
};

/**
 * Opciones por defecto para jobs
 */
const defaultJobOptions: JobsOptions = {
  attempts: 5,
  backoff: {
    type: 'exponential',
    settings: {
      delay: 2000,
      factor: 2,
      jitter: true
    }
  },
  removeOnComplete: 100,
  removeOnFail: 50
};

/**
 * Opciones de cola con rate limiting
 */
const queueOptions: QueueOptions = {
  connection: redisConnection,
  defaultJobOptions,
  settings: {
    stalledInterval: 30000,
    maxStalledCount: 1
  }
};

/**
 * Instancias de colas
 */
let queues: {
  observe: Queue<ObserveDepositJob>;
  confirm: Queue<ConfirmPaymentJob>;
  webhook: Queue<WebhookJob>;
} | null = null;

/**
 * Obtiene las instancias de colas, creándolas si es necesario
 * @returns Objeto con todas las colas
 */
export function getQueues() {
  if (!queues) {
    try {
      queues = {
        observe: new Queue<ObserveDepositJob>(QUEUE_OBSERVE, {
          ...queueOptions,
          settings: {
            ...queueOptions.settings,
            // Rate limit para observación: 10 jobs por segundo
            limiter: {
              max: 10,
              duration: 1000
            }
          }
        }),
        confirm: new Queue<ConfirmPaymentJob>(QUEUE_CONFIRM, {
          ...queueOptions,
          settings: {
            ...queueOptions.settings,
            // Rate limit para confirmación: 20 jobs por segundo
            limiter: {
              max: 20,
              duration: 1000
            }
          }
        }),
        webhook: new Queue<WebhookJob>(QUEUE_WEBHOOK, {
          ...queueOptions,
          settings: {
            ...queueOptions.settings,
            // Rate limit para webhooks: 5 jobs por segundo
            limiter: {
              max: 5,
              duration: 1000
            }
          }
        })
      };
    } catch (error) {
      throw wrapUnknown(error, 'Failed to initialize BullMQ queues');
    }
  }
  return queues;
}

/**
 * Cierra todas las colas
 */
export async function closeQueues(): Promise<void> {
  if (!queues) return;

  try {
    await Promise.all([
      queues.observe.close(),
      queues.confirm.close(),
      queues.webhook.close()
    ]);
    queues = null;
  } catch (error) {
    throw wrapUnknown(error, 'Failed to close BullMQ queues');
  }
}

/**
 * Añade un job de observación de depósito
 * @param paymentId ID del pago a observar
 */
export async function addObserve(paymentId: string): Promise<void> {
  if (!paymentId?.trim()) {
    throw new ValidationError('paymentId is required for observe job');
  }

  try {
    const queueInstances = getQueues();
    const jobId = observeJobId(paymentId);
    
    await queueInstances.observe.add(
      'observe-deposit',
      { paymentId: paymentId.trim() },
      { jobId }
    );
  } catch (error) {
    throw wrapUnknown(error, `Failed to enqueue observe job for payment ${paymentId}`);
  }
}

/**
 * Añade un job de confirmación de pago
 * @param paymentId ID del pago
 * @param txHash Hash de la transacción
 */
export async function addConfirm(paymentId: string, txHash: string): Promise<void> {
  if (!paymentId?.trim()) {
    throw new ValidationError('paymentId is required for confirm job');
  }
  if (!txHash?.trim()) {
    throw new ValidationError('txHash is required for confirm job');
  }

  try {
    const queueInstances = getQueues();
    const jobId = confirmJobId(paymentId, txHash);
    
    await queueInstances.confirm.add(
      'confirm-payment',
      { 
        paymentId: paymentId.trim(),
        txHash: txHash.trim()
      },
      { jobId }
    );
  } catch (error) {
    throw wrapUnknown(error, `Failed to enqueue confirm job for payment ${paymentId}, tx ${txHash}`);
  }
}

/**
 * Añade un job de webhook
 * @param event Evento de dominio
 */
export async function addWebhook(event: DomainEvent): Promise<void> {
  if (!event?.id?.trim()) {
    throw new ValidationError('event.id is required for webhook job');
  }
  if (!event.type?.trim()) {
    throw new ValidationError('event.type is required for webhook job');
  }

  try {
    const queueInstances = getQueues();
    const jobId = webhookJobId(event.id);
    
    await queueInstances.webhook.add(
      'dispatch-webhook',
      { event },
      { jobId }
    );
  } catch (error) {
    throw wrapUnknown(error, `Failed to enqueue webhook job for event ${event.id}`);
  }
}