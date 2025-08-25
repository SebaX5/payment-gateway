import type { Result } from '../../shared/types.js'
import { AppError } from '../../shared/errors.js'
import type { PaymentRepository } from '../../domain/payment/index.js'
import type { GetPaymentInput, PaymentView } from './types.js'
import { toPaymentView } from './types.js'

/**
 * Dependencias del caso de uso GetPayment.
 */
export interface GetPaymentDeps {
  readonly repo: PaymentRepository
}

/**
 * Caso de uso para obtener el estado actual de un pago.
 */
export class GetPayment {
  constructor(private readonly deps: GetPaymentDeps) {}

  /**
   * Ejecuta la consulta de un pago por ID.
   * @param input Datos de entrada con paymentId
   * @returns Result con PaymentView o error
   */
  async exec(input: GetPaymentInput): Promise<Result<PaymentView, AppError>> {
    try {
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

      const result = await this.deps.repo.findById(input.paymentId.trim())
      
      if (!result.success) {
        return {
          success: false,
          error: result.error
        }
      }

      return {
        success: true,
        data: toPaymentView(result.data)
      }
    } catch (error) {
      return {
        success: false,
        error: new AppError(
          'Unexpected error retrieving payment',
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