import type { Result } from '../../shared/types.js'
import { ValidationError, AppError } from '../../shared/errors.js'
import type { PaymentRepository, JobQueue } from '../../domain/payment/index.js'
import { Payment } from '../../domain/payment/index.js'
import type {
  CreatePaymentIntentInput,
  CreatePaymentIntentOutput,
  ChainConfig,
  Clock,
  Uuid,
  ExpirationPolicy
} from './types.js'
import { toPaymentView, normalizeToken, parseAmount, DEFAULT_EXPIRATION_POLICY } from './types.js'

/**
 * Dependencias del caso de uso CreatePaymentIntent.
 */
export interface CreatePaymentIntentDeps {
  readonly repo: PaymentRepository
  readonly jobQueue: JobQueue
  readonly chains: Map<number, ChainConfig>
  readonly clock: Clock
  readonly uuid: Uuid
  readonly policies?: {
    readonly expiration?: ExpirationPolicy
  }
}

/**
 * Caso de uso para crear un intent de pago.
 * Valida entrada, crea entidad Payment y encola observación de depósito.
 */
export class CreatePaymentIntent {
  private readonly expirationPolicy: ExpirationPolicy

  constructor(private readonly deps: CreatePaymentIntentDeps) {
    this.expirationPolicy = deps.policies?.expiration ?? DEFAULT_EXPIRATION_POLICY
  }

  /**
   * Ejecuta la creación de un intent de pago.
   * @param input Datos del pago a crear
   * @returns Result con PaymentView o error
   */
  async exec(input: CreatePaymentIntentInput): Promise<Result<CreatePaymentIntentOutput, AppError>> {
    try {
      // Validar cadena soportada
      const chainConfig = this.deps.chains.get(input.chainId)
      if (!chainConfig) {
        return {
          success: false,
          error: new ValidationError(`Unsupported chain: ${input.chainId}`, {
            chainId: input.chainId
          })
        }
      }

      // Validar token permitido
      const normalizedToken = normalizeToken(input.token)
      const isNativeToken = normalizedToken === chainConfig.nativeToken.toUpperCase()
      const isAllowedToken = chainConfig.allowedTokens
        .map(t => t.toUpperCase())
        .includes(normalizedToken)

      if (!isNativeToken && !isAllowedToken) {
        return {
          success: false,
          error: new ValidationError(`Token not allowed on chain ${input.chainId}: ${input.token}`, {
            chainId: input.chainId,
            token: input.token,
            allowedTokens: chainConfig.allowedTokens
          })
        }
      }

      // Validar y parsear monto
      let amount: bigint
      try {
        amount = parseAmount(input.amount, input.decimals)
      } catch (error) {
        return {
          success: false,
          error: new ValidationError(`Invalid amount: ${input.amount}`, {
            amount: input.amount,
            decimals: input.decimals,
            cause: error
          })
        }
      }

      if (amount <= 0n) {
        return {
          success: false,
          error: new ValidationError('Amount must be greater than zero', {
            amount: input.amount
          })
        }
      }

      // Validar TTL
      const ttlMinutes = input.ttlMinutes ?? this.expirationPolicy.defaultTtlMinutes
      if (ttlMinutes < this.expirationPolicy.minTtlMinutes || 
          ttlMinutes > this.expirationPolicy.maxTtlMinutes) {
        return {
          success: false,
          error: new ValidationError(
            `TTL must be between ${this.expirationPolicy.minTtlMinutes} and ${this.expirationPolicy.maxTtlMinutes} minutes`,
            {
              ttlMinutes,
              minTtl: this.expirationPolicy.minTtlMinutes,
              maxTtl: this.expirationPolicy.maxTtlMinutes
            }
          )
        }
      }

      // Calcular expiración
      const now = this.deps.clock.now()
      const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000)

      // Crear entidad Payment
      const paymentResult = Payment.create({
        id: this.deps.uuid.v7(),
        merchantId: input.merchantId,
        chainId: input.chainId,
        token: normalizedToken,
        amount,
        decimals: input.decimals,
        depositAddress: input.depositAddress,
        requiredConf: input.requiredConf,
        expiresAt,
        metadata: input.metadata
      })

      if (!paymentResult.success) {
        return {
          success: false,
          error: paymentResult.error
        }
      }

      const payment = paymentResult.data

      // Persistir
      const saveResult = await this.deps.repo.save(payment)
      if (!saveResult.success) {
        return {
          success: false,
          error: saveResult.error
        }
      }

      // Encolar observación de depósito
      try {
        await this.deps.jobQueue.enqueueObserveDeposit(payment.id)
      } catch (error) {
        // El pago ya está creado, pero falló la cola
        // En un sistema real, esto podría requerir compensación
        return {
          success: false,
          error: new AppError(
            'Payment created but failed to enqueue deposit observation',
            'job_queue_error',
            {
              paymentId: payment.id,
              cause: error
            }
          )
        }
      }

      return {
        success: true,
        data: {
          payment: toPaymentView(payment),
          expiresAt: expiresAt.toISOString()
        }
      }
    } catch (error) {
      return {
        success: false,
        error: new AppError(
          'Unexpected error creating payment intent',
          'internal_error',
          { cause: error }
        )
      }
    }
  }
}