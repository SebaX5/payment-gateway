import type { Result } from '../../shared/types.js'
import { AppError } from '../../shared/errors.js'
import type { WebhookDispatcher, DomainEvent } from '../../domain/payment/index.js'
import type { DispatchWebhookInput } from './types.js'

/**
 * Dependencias del caso de uso DispatchWebhooks.
 */
export interface DispatchWebhooksDeps {
  readonly dispatcher: WebhookDispatcher
}

/**
 * Caso de uso para despachar webhooks de eventos de dominio.
 * Útil para workers que procesan colas de webhooks.
 */
export class DispatchWebhooks {
  constructor(private readonly deps: DispatchWebhooksDeps) {}

  /**
   * Ejecuta el despacho de un webhook.
   * @param input Datos del evento a despachar
   * @returns Result con void o error
   */
  async exec(input: DispatchWebhookInput): Promise<Result<void, AppError>> {
    try {
      // Validar entrada
      if (!input.eventId || input.eventId.trim().length === 0) {
        return {
          success: false,
          error: new AppError(
            'Event ID is required',
            'validation_error',
            { eventId: input.eventId }
          )
        }
      }

      if (!input.paymentId || input.paymentId.trim().length === 0) {
        return {
          success: false,
          error: new AppError(
            'Payment ID is required',
            'validation_error',
            { paymentId: input.paymentId }
          )
        }
      }

      if (!input.merchantId || input.merchantId.trim().length === 0) {
        return {
          success: false,
          error: new AppError(
            'Merchant ID is required',
            'validation_error',
            { merchantId: input.merchantId }
          )
        }
      }

      // Reconstruir evento de dominio
      let occurredAt: Date
      try {
        occurredAt = new Date(input.occurredAt)
        if (isNaN(occurredAt.getTime())) {
          throw new Error('Invalid date')
        }
      } catch (error) {
        return {
          success: false,
          error: new AppError(
            'Invalid occurredAt date format',
            'validation_error',
            {
              occurredAt: input.occurredAt,
              cause: error
            }
          )
        }
      }

      const event: DomainEvent = {
        eventId: input.eventId.trim(),
        type: input.eventType,
        occurredAt,
        paymentId: input.paymentId.trim(),
        merchantId: input.merchantId.trim(),
        chainId: input.chainId,
        ...input.data
      } as DomainEvent

      // Despachar webhook
      const dispatchResult = await this.deps.dispatcher.dispatch(event)
      
      if (!dispatchResult.success) {
        // Mapear tipos de error para determinar si es reintentable
        const error = dispatchResult.error
        
        if (error.code === 'external_dependency_error') {
          // Error externo, podría ser temporal
          return {
            success: false,
            error: new AppError(
              'External service error dispatching webhook',
              'webhook_dispatch_failed',
              {
                eventId: input.eventId,
                paymentId: input.paymentId,
                isRetryable: true,
                cause: error
              }
            )
          }
        } else if (error.code === 'retryable_error') {
          // Error explícitamente reintentable
          return {
            success: false,
            error: new AppError(
              'Retryable error dispatching webhook',
              'webhook_dispatch_retryable',
              {
                eventId: input.eventId,
                paymentId: input.paymentId,
                isRetryable: true,
                cause: error
              }
            )
          }
        } else {
          // Error no reintentable
          return {
            success: false,
            error: new AppError(
              'Non-retryable error dispatching webhook',
              'webhook_dispatch_permanent_failure',
              {
                eventId: input.eventId,
                paymentId: input.paymentId,
                isRetryable: false,
                cause: error
              }
            )
          }
        }
      }

      return {
        success: true,
        data: undefined
      }
    } catch (error) {
      return {
        success: false,
        error: new AppError(
          'Unexpected error dispatching webhook',
          'internal_error',
          {
            eventId: input.eventId,
            paymentId: input.paymentId,
            cause: error
          }
        )
      }
    }
  }
}