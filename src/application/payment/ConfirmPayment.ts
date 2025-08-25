import type { Result } from '../../shared/types.js'
import { ValidationError, AppError } from '../../shared/errors.js'
import type { PaymentRepository, JobQueue, ChainClient } from '../../domain/payment/index.js'
import type { ConfirmPaymentInput, PaymentView } from './types.js'
import { toPaymentView } from './types.js'

/**
 * Dependencias del caso de uso ConfirmPayment.
 */
export interface ConfirmPaymentDeps {
  readonly repo: PaymentRepository
  readonly chain: ChainClient
  readonly jobQueue: JobQueue
}

/**
 * Caso de uso para confirmar pagos acumulando confirmaciones.
 * Transiciona a CONFIRMED cuando se alcanza el umbral requerido.
 */
export class ConfirmPayment {
  constructor(private readonly deps: ConfirmPaymentDeps) {}

  /**
   * Ejecuta la confirmación de un pago.
   * @param input Datos de entrada con paymentId
   * @returns Result con PaymentView actualizado o error
   */
  async exec(input: ConfirmPaymentInput): Promise<Result<PaymentView, AppError>> {
    try {
      if (!input.paymentId || input.paymentId.trim().length === 0) {
        return {
          success: false,
          error: new ValidationError('Payment ID is required', {
            paymentId: input.paymentId
          })
        }
      }

      // Cargar pago
      const paymentResult = await this.deps.repo.findById(input.paymentId.trim())
      if (!paymentResult.success) {
        return {
          success: false,
          error: paymentResult.error
        }
      }

      const payment = paymentResult.data

      // Validar que tenga txHash
      if (!payment.txHash) {
        return {
          success: false,
          error: new ValidationError(
            'Payment has no transaction hash to confirm',
            {
              paymentId: payment.id,
              status: payment.status
            }
          )
        }
      }

      // Validar estado
      if (payment.status !== 'OBSERVED') {
        return {
          success: false,
          error: new ValidationError(
            `Cannot confirm payment in status ${payment.status}`,
            {
              paymentId: payment.id,
              currentStatus: payment.status
            }
          )
        }
      }

      // Obtener bloque actual
      let currentBlock: number
      try {
        currentBlock = await this.deps.chain.getCurrentBlock(payment.chainId)
      } catch (error) {
        return {
          success: false,
          error: new AppError(
            'Failed to get current block',
            'chain_client_error',
            {
              paymentId: payment.id,
              chainId: payment.chainId,
              cause: error
            }
          )
        }
      }

      // Obtener recibo de transacción
      const receiptResult = await this.deps.chain.getTxReceipt(
        payment.chainId,
        payment.txHash
      )
      
      if (!receiptResult.success) {
        return {
          success: false,
          error: new AppError(
            'Transaction receipt not found',
            'tx_receipt_not_found',
            {
              paymentId: payment.id,
              txHash: payment.txHash,
              chainId: payment.chainId
            }
          )
        }
      }

      const { blockNumber } = receiptResult.data

      // Calcular confirmaciones
      const confirmations = Math.max(0, currentBlock - blockNumber + 1)

      // Aplicar confirmaciones
      const confirmResult = payment.applyConfirmations(confirmations)
      if (!confirmResult.success) {
        return {
          success: false,
          error: confirmResult.error
        }
      }

      const { payment: updatedPayment, events } = confirmResult.data

      // Guardar cambios
      const saveResult = await this.deps.repo.save(updatedPayment, {
        expectedStatus: 'OBSERVED'
      })
      if (!saveResult.success) {
        return {
          success: false,
          error: saveResult.error
        }
      }

      // Procesar eventos generados
      if (events && events.length > 0) {
        for (const event of events) {
          try {
            await this.deps.jobQueue.enqueueWebhook(event)
          } catch (error) {
            // Log error pero no fallar el caso de uso
            // En un sistema real, esto podría requerir retry o DLQ
          }
        }
      }

      // Si no está confirmado aún, re-encolar para siguiente verificación
      if (updatedPayment.status === 'OBSERVED') {
        try {
          // Esperar un poco antes de la siguiente verificación
          setTimeout(async () => {
            await this.deps.jobQueue.enqueueConfirmPayment(
              updatedPayment.id,
              updatedPayment.txHash!
            )
          }, 30000) // 30 segundos
        } catch (error) {
          // Error al re-encolar, pero el estado ya se actualizó
        }
      }

      return {
        success: true,
        data: toPaymentView(updatedPayment)
      }
    } catch (error) {
      return {
        success: false,
        error: new AppError(
          'Unexpected error confirming payment',
          'internal_error',
          {
            paymentId: input.paymentId,
            cause: error
          }
        )
      }
    }
  }
}