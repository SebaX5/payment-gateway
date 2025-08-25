import type { Result } from '../../shared/types.js'
import { AppError } from '../../shared/errors.js'
import type { PaymentRepository, JobQueue } from '../../domain/payment/index.js'
import type {
  ExpirePendingPaymentsInput,
  ExpirePendingPaymentsOutput,
  Clock
} from './types.js'

/**
 * Dependencias del caso de uso ExpirePendingPayments.
 */
export interface ExpirePendingPaymentsDeps {
  readonly repo: PaymentRepository
  readonly clock: Clock
  readonly jobQueue: JobQueue
}

/**
 * Caso de uso para expirar pagos pendientes vencidos.
 * Procesa lotes de pagos y los transiciona a EXPIRED.
 */
export class ExpirePendingPayments {
  constructor(private readonly deps: ExpirePendingPaymentsDeps) {}

  /**
   * Ejecuta la expiración de pagos pendientes.
   * @param input Parámetros de entrada
   * @returns Result con IDs de pagos expirados o error
   */
  async exec(input: ExpirePendingPaymentsInput): Promise<Result<ExpirePendingPaymentsOutput, AppError>> {
    try {
      const limit = input.limit ?? 100
      const now = this.deps.clock.now()
      
      if (limit <= 0 || limit > 1000) {
        return {
          success: false,
          error: new AppError(
            'Limit must be between 1 and 1000',
            'validation_error',
            { limit }
          )
        }
      }

      // Buscar candidatos a expiración
      let candidates
      try {
        candidates = await this.deps.repo.findPendingExpired(now, limit)
      } catch (error) {
        return {
          success: false,
          error: new AppError(
            'Failed to find pending expired payments',
            'repository_error',
            { cause: error }
          )
        }
      }

      const expiredIds: string[] = []
      const errors: Array<{ paymentId: string; error: AppError }> = []

      // Procesar cada candidato
      for (const payment of candidates) {
        try {
          // Aplicar expiración
          const expireResult = payment.expire(now)
          if (!expireResult.success) {
            errors.push({
              paymentId: payment.id,
              error: expireResult.error
            })
            continue
          }

          const { payment: expiredPayment, events } = expireResult.data

          // Guardar cambios
          const saveResult = await this.deps.repo.save(expiredPayment)
          if (!saveResult.success) {
            errors.push({
              paymentId: payment.id,
              error: saveResult.error
            })
            continue
          }

          expiredIds.push(expiredPayment.id)

          // Encolar webhooks para eventos
          if (events && events.length > 0) {
            for (const event of events) {
              try {
                await this.deps.jobQueue.enqueueWebhook(event)
              } catch (error) {
                // Log error pero continuar con otros pagos
                // En un sistema real, esto podría ir a DLQ
              }
            }
          }
        } catch (error) {
          errors.push({
            paymentId: payment.id,
            error: new AppError(
              'Unexpected error expiring payment',
              'internal_error',
              {
                paymentId: payment.id,
                cause: error
              }
            )
          })
        }
      }

      // Si hay errores pero también éxitos, devolver éxito parcial
      if (errors.length > 0 && expiredIds.length === 0) {
        return {
          success: false,
          error: new AppError(
            `Failed to expire any payments. First error: ${errors[0].error.message}`,
            'batch_processing_failed',
            {
              totalCandidates: candidates.length,
              errors: errors.map(e => ({
                paymentId: e.paymentId,
                code: e.error.code,
                message: e.error.message
              }))
            }
          )
        }
      }

      return {
        success: true,
        data: {
          expiredIds
        }
      }
    } catch (error) {
      return {
        success: false,
        error: new AppError(
          'Unexpected error in expire pending payments',
          'internal_error',
          { cause: error }
        )
      }
    }
  }
}