import type { Result } from '../../shared/types.js'
import { ValidationError, AppError } from '../../shared/errors.js'
import type { PaymentRepository, JobQueue, ChainClient } from '../../domain/payment/index.js'
import type {
  ObserveDepositInput,
  PaymentView,
  AmountMatchPolicy
} from './types.js'
import { toPaymentView, MINIMUM_AMOUNT_POLICY } from './types.js'

/**
 * Dependencias del caso de uso ObserveDeposit.
 */
export interface ObserveDepositDeps {
  readonly repo: PaymentRepository
  readonly chain: ChainClient
  readonly jobQueue: JobQueue
  readonly policies?: {
    readonly amountMatch?: AmountMatchPolicy
  }
}

/**
 * Caso de uso para observar depósitos en blockchain.
 * Detecta transacciones hacia la dirección de depósito y transiciona a OBSERVED.
 */
export class ObserveDeposit {
  private readonly amountMatchPolicy: AmountMatchPolicy

  constructor(private readonly deps: ObserveDepositDeps) {
    this.amountMatchPolicy = deps.policies?.amountMatch ?? MINIMUM_AMOUNT_POLICY
  }

  /**
   * Ejecuta la observación de depósito para un pago.
   * @param input Datos de entrada con paymentId
   * @returns Result con PaymentView actualizado o error
   */
  async exec(input: ObserveDepositInput): Promise<Result<PaymentView, AppError>> {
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

      // Validar estado
      if (payment.status !== 'PENDING') {
        return {
          success: false,
          error: new ValidationError(
            `Cannot observe deposit for payment in status ${payment.status}`,
            {
              paymentId: payment.id,
              currentStatus: payment.status
            }
          )
        }
      }

      // Verificar expiración
      const now = new Date()
      if (now >= payment.expiresAt) {
        return {
          success: false,
          error: new ValidationError(
            'Payment has expired',
            {
              paymentId: payment.id,
              expiresAt: payment.expiresAt.toISOString(),
              now: now.toISOString()
            }
          )
        }
      }

      // Buscar transacción
      let txResult: Result<{ txHash: string; amount: bigint }, any>

      // Determinar si es token nativo o ERC-20
      const isNativeToken = this.isNativeToken(payment.token, payment.chainId)
      
      if (isNativeToken) {
        // Para tokens nativos, buscar transferencia directa
        // Nota: Esta implementación es simplificada
        // En la práctica, necesitarías un método específico en ChainClient
        txResult = await this.deps.chain.findErc20TransferTo({
          chainId: payment.chainId,
          token: '0x0000000000000000000000000000000000000000', // Dirección especial para ETH
          to: payment.depositAddress,
          minAmount: payment.amount
        })
      } else {
        // Para tokens ERC-20
        txResult = await this.deps.chain.findErc20TransferTo({
          chainId: payment.chainId,
          token: payment.token,
          to: payment.depositAddress,
          minAmount: payment.amount
        })
      }

      if (!txResult.success) {
        // No se encontró transacción, no es error
        return {
          success: false,
          error: new AppError(
            'No deposit transaction found yet',
            'deposit_not_found',
            {
              paymentId: payment.id,
              depositAddress: payment.depositAddress,
              chainId: payment.chainId,
              token: payment.token
            }
          )
        }
      }

      const { txHash, amount: receivedAmount } = txResult.data

      // Aplicar política de coincidencia de monto
      const amountMatches = this.amountMatchPolicy.type === 'exact'
        ? receivedAmount === payment.amount
        : receivedAmount >= payment.amount

      if (!amountMatches) {
        return {
          success: false,
          error: new ValidationError(
            `Received amount does not match policy (${this.amountMatchPolicy.type})`,
            {
              paymentId: payment.id,
              expectedAmount: payment.amount.toString(),
              receivedAmount: receivedAmount.toString(),
              policy: this.amountMatchPolicy.type
            }
          )
        }
      }

      // Aplicar observación de depósito
      const observeResult = payment.observeDeposit(txHash, receivedAmount)
      if (!observeResult.success) {
        return {
          success: false,
          error: observeResult.error
        }
      }

      const { payment: updatedPayment } = observeResult.data

      // Guardar cambios
      const saveResult = await this.deps.repo.save(updatedPayment, {
        expectedStatus: 'PENDING'
      })
      if (!saveResult.success) {
        return {
          success: false,
          error: saveResult.error
        }
      }

      // Encolar confirmación
      try {
        await this.deps.jobQueue.enqueueConfirmPayment(updatedPayment.id, txHash)
      } catch (error) {
        // El estado ya cambió, pero falló la cola
        return {
          success: false,
          error: new AppError(
            'Deposit observed but failed to enqueue confirmation',
            'job_queue_error',
            {
              paymentId: updatedPayment.id,
              txHash,
              cause: error
            }
          )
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
          'Unexpected error observing deposit',
          'internal_error',
          {
            paymentId: input.paymentId,
            cause: error
          }
        )
      }
    }
  }

  /**
   * Determina si un token es nativo de la cadena.
   * @param token Símbolo del token
   * @param chainId ID de la cadena
   * @returns true si es token nativo
   */
  private isNativeToken(token: string, chainId: number): boolean {
    const nativeTokens: Record<number, string> = {
      1: 'ETH',     // Ethereum
      137: 'MATIC', // Polygon
      56: 'BNB',    // BSC
      43114: 'AVAX' // Avalanche
    }
    
    return nativeTokens[chainId]?.toUpperCase() === token.toUpperCase()
  }
}