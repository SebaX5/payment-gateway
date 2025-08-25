import type { Job, Processor } from 'bullmq';
import type { DispatchWebhooks } from '../../../application/payment/index.js';
import { ValidationError, isRetryableError } from '../../../shared/errors.js';
import { isOk } from '../../../shared/types.js';
import type { WebhookJob } from '../types.js';

/**
 * Dependencias del processor de despacho de webhooks
 */
export interface WebhookDispatchProcessorDeps {
  readonly useCase: DispatchWebhooks;
}

/**
 * Construye el processor para despachar webhooks
 * @param deps Dependencias del processor
 * @returns Processor compatible con BullMQ
 */
export function buildWebhookDispatchProcessor(
  deps: WebhookDispatchProcessorDeps
): Processor<WebhookJob> {
  const { useCase } = deps;

  if (!useCase) {
    throw new ValidationError('useCase is required for webhook dispatch processor');
  }

  return async (job: Job<WebhookJob>) => {
    const { event } = job.data;

    // Validar entrada
    if (!event) {
      throw new ValidationError(`Invalid event in webhook job ${job.id}: event is required`);
    }
    if (!event.id?.trim()) {
      throw new ValidationError(`Invalid event.id in webhook job ${job.id}: event.id is required`);
    }
    if (!event.type?.trim()) {
      throw new ValidationError(`Invalid event.type in webhook job ${job.id}: event.type is required`);
    }

    try {
      // Ejecutar caso de uso
      const result = await useCase.exec({ event });

      if (isOk(result)) {
        return { 
          success: true, 
          eventId: event.id,
          eventType: event.type,
          dispatchedAt: new Date().toISOString()
        };
      } else {
        const error = result.error;
        
        // Determinar si es un error reintetable (ej. 5xx del receptor)
        if (isRetryableError(error)) {
          throw error; // BullMQ reintentará
        }
        
        // Error no reintetable (ej. 4xx), marcar como completado
        return { 
          success: false, 
          error: error.message,
          eventId: event.id,
          eventType: event.type,
          nonRetryable: true
        };
      }
    } catch (error) {
      // No filtrar excepciones, dejar que BullMQ determine si reintentar
      if (error instanceof Error) {
        // Si es explícitamente no reintetable, completar
        if (!isRetryableError(error)) {
          return {
            success: false,
            error: error.message,
            eventId: event.id,
            eventType: event.type,
            nonRetryable: true
          };
        }
        
        // Error reintetable, relanzar para que BullMQ reintente
        throw error;
      }
      
      // Error desconocido, relanzar
      throw error;
    }
  };
}