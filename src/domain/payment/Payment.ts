import { generateUuidV7 } from '../../shared/crypto.js'
import type { Result } from '../../shared/types.js'
import { ValidationError, AppError } from '../../shared/errors.js'
import type { PaymentStatus } from './PaymentStatus.js'
import { canTransition, assertTransition } from './PaymentStatus.js'
import type { DomainEvent } from './PaymentEvents.js'
import {
  makePaymentCreated,
  makeDepositObserved,
  makePaymentConfirmed,
  makePaymentExpired,
  makePaymentCanceled
} from './PaymentEvents.js'
import {
  InvalidAmountError,
  InvalidDecimalsError,
  InvalidAddressError,
  UnsupportedTokenError,
  AlreadyConfirmedError,
  PaymentExpiredError,
  ConfirmationRegressionError
} from './errors.js'

/**
 * Propiedades inmutables de un pago.
 */
export interface PaymentProps {
  readonly id: string
  readonly merchantId: string
  readonly chainId: number
  readonly token: string
  readonly amount: bigint
  readonly decimals: number
  readonly depositAddress: string
  readonly status: PaymentStatus
  readonly txHash?: string
  readonly confirmations: number
  readonly requiredConf: number
  readonly expiresAt: Date
  readonly metadata?: Record<string, unknown>
  readonly createdAt: Date
  readonly updatedAt: Date
}

/**
 * Datos de entrada para crear un pago.
 */
export type CreatePaymentInput = Omit<
  PaymentProps,
  'id' | 'status' | 'confirmations' | 'createdAt' | 'updatedAt'
> & {
  id?: string
}

/**
 * Resultado de operaciones que modifican el pago.
 */
export interface PaymentOperationResult {
  readonly payment: Payment
  readonly events?: DomainEvent[]
}

/**
 * Entidad agregada Payment con invariantes de dominio.
 */
export class Payment {
  private constructor(private readonly props: PaymentProps) {
    Object.freeze(this.props)
  }

  /**
   * Crea una nueva instancia de Payment validando invariantes.
   * @param input Datos del pago a crear
   * @returns Result con Payment o ValidationError
   */
  static create(input: CreatePaymentInput): Result<Payment, ValidationError> {
    try {
      // Validaciones de invariantes
      if (input.amount <= 0n) {
        return {
          success: false,
          error: new InvalidAmountError('Amount must be greater than zero', {
            amount: input.amount.toString()
          })
        }
      }

      if (input.decimals < 0 || input.decimals > 36) {
        return {
          success: false,
          error: new InvalidDecimalsError('Decimals must be between 0 and 36', {
            decimals: input.decimals
          })
        }
      }

      if (!input.depositAddress || input.depositAddress.trim().length === 0) {
        return {
          success: false,
          error: new InvalidAddressError('Deposit address cannot be empty')
        }
      }

      if (input.requiredConf <= 0) {
        return {
          success: false,
          error: new ValidationError('Required confirmations must be greater than zero', {
            requiredConf: input.requiredConf
          })
        }
      }

      if (!input.token || input.token.trim().length === 0) {
        return {
          success: false,
          error: new UnsupportedTokenError('Token cannot be empty')
        }
      }

      const now = new Date()
      const props: PaymentProps = {
        id: input.id || generateUuidV7(),
        merchantId: input.merchantId,
        chainId: input.chainId,
        token: input.token.trim(),
        amount: input.amount,
        decimals: input.decimals,
        depositAddress: input.depositAddress.trim(),
        status: 'PENDING',
        txHash: input.txHash,
        confirmations: 0,
        requiredConf: input.requiredConf,
        expiresAt: input.expiresAt,
        metadata: input.metadata ? { ...input.metadata } : undefined,
        createdAt: now,
        updatedAt: now
      }

      return {
        success: true,
        data: new Payment(props)
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof AppError ? error : new ValidationError(
          'Failed to create payment',
          { cause: error }
        )
      }
    }
  }

  /**
   * Reconstruye Payment desde datos de persistencia.
   * @param props Propiedades del pago desde BD
   * @returns Result con Payment o ValidationError
   */
  static fromPersistence(props: PaymentProps): Result<Payment, ValidationError> {
    try {
      // Validaciones básicas para datos de BD
      if (!props.id || props.id.trim().length === 0) {
        return {
          success: false,
          error: new ValidationError('Payment ID is required')
        }
      }

      if (props.amount <= 0n) {
        return {
          success: false,
          error: new InvalidAmountError('Invalid amount in persisted data', {
            amount: props.amount.toString()
          })
        }
      }

      return {
        success: true,
        data: new Payment({ ...props })
      }
    } catch (error) {
      return {
        success: false,
        error: new ValidationError('Failed to reconstruct payment from persistence', {
          cause: error
        })
      }
    }
  }

  /**
   * Observa un depósito en la blockchain.
   * @param txHash Hash de la transacción
   * @param receivedAmount Cantidad recibida
   * @returns Result con nuevo Payment y eventos
   */
  observeDeposit(
    txHash: string,
    receivedAmount: bigint
  ): Result<PaymentOperationResult, AppError> {
    try {
      if (this.props.status !== 'PENDING') {
        return {
          success: false,
          error: new ValidationError(
            `Cannot observe deposit in status ${this.props.status}`,
            { currentStatus: this.props.status }
          )
        }
      }

      if (receivedAmount < this.props.amount) {
        return {
          success: false,
          error: new ValidationError('Received amount is less than required', {
            required: this.props.amount.toString(),
            received: receivedAmount.toString()
          })
        }
      }

      if (!txHash || txHash.trim().length === 0) {
        return {
          success: false,
          error: new ValidationError('Transaction hash is required')
        }
      }

      assertTransition(this.props.status, 'OBSERVED')

      const newProps: PaymentProps = {
        ...this.props,
        status: 'OBSERVED',
        txHash: txHash.trim(),
        updatedAt: new Date()
      }

      const newPayment = new Payment(newProps)
      const events = [
        makeDepositObserved(newPayment, txHash.trim(), receivedAmount)
      ]

      return {
        success: true,
        data: { payment: newPayment, events }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof AppError ? error : new ValidationError(
          'Failed to observe deposit',
          { cause: error }
        )
      }
    }
  }

  /**
   * Aplica nuevas confirmaciones al pago.
   * @param newCount Nuevo número de confirmaciones
   * @returns Result con nuevo Payment y eventos
   */
  applyConfirmations(newCount: number): Result<PaymentOperationResult, AppError> {
    try {
      if (newCount < 0) {
        return {
          success: false,
          error: new ValidationError('Confirmations cannot be negative', {
            newCount
          })
        }
      }

      if (newCount < this.props.confirmations) {
        return {
          success: false,
          error: new ConfirmationRegressionError(
            'Confirmations cannot decrease',
            {
              current: this.props.confirmations,
              new: newCount
            }
          )
        }
      }

      if (this.props.status === 'CONFIRMED') {
        return {
          success: false,
          error: new AlreadyConfirmedError()
        }
      }

      const shouldConfirm = newCount >= this.props.requiredConf && 
                           this.props.status === 'OBSERVED'

      const newStatus: PaymentStatus = shouldConfirm ? 'CONFIRMED' : this.props.status
      
      if (newStatus !== this.props.status) {
        assertTransition(this.props.status, newStatus)
      }

      const newProps: PaymentProps = {
        ...this.props,
        status: newStatus,
        confirmations: newCount,
        updatedAt: new Date()
      }

      const newPayment = new Payment(newProps)
      const events: DomainEvent[] = []

      if (shouldConfirm) {
        events.push(makePaymentConfirmed(newPayment))
      }

      return {
        success: true,
        data: { payment: newPayment, events }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof AppError ? error : new ValidationError(
          'Failed to apply confirmations',
          { cause: error }
        )
      }
    }
  }

  /**
   * Expira el pago si ha pasado el tiempo límite.
   * @param now Fecha actual
   * @returns Result con nuevo Payment y eventos
   */
  expire(now: Date): Result<PaymentOperationResult, AppError> {
    try {
      if (now < this.props.expiresAt) {
        return {
          success: false,
          error: new ValidationError('Payment has not yet expired', {
            expiresAt: this.props.expiresAt.toISOString(),
            now: now.toISOString()
          })
        }
      }

      if (!['PENDING', 'OBSERVED'].includes(this.props.status)) {
        return {
          success: false,
          error: new ValidationError(
            `Cannot expire payment in status ${this.props.status}`,
            { currentStatus: this.props.status }
          )
        }
      }

      assertTransition(this.props.status, 'EXPIRED')

      const newProps: PaymentProps = {
        ...this.props,
        status: 'EXPIRED',
        updatedAt: new Date()
      }

      const newPayment = new Payment(newProps)
      const events = [makePaymentExpired(newPayment)]

      return {
        success: true,
        data: { payment: newPayment, events }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof AppError ? error : new ValidationError(
          'Failed to expire payment',
          { cause: error }
        )
      }
    }
  }

  /**
   * Cancela el pago manualmente.
   * @param reason Razón de la cancelación
   * @returns Result con nuevo Payment y eventos
   */
  cancel(reason?: string): Result<PaymentOperationResult, AppError> {
    try {
      if (this.props.status !== 'PENDING') {
        return {
          success: false,
          error: new ValidationError(
            `Cannot cancel payment in status ${this.props.status}`,
            { currentStatus: this.props.status }
          )
        }
      }

      assertTransition(this.props.status, 'CANCELED')

      const newProps: PaymentProps = {
        ...this.props,
        status: 'CANCELED',
        updatedAt: new Date()
      }

      const newPayment = new Payment(newProps)
      const events = [makePaymentCanceled(newPayment, reason)]

      return {
        success: true,
        data: { payment: newPayment, events }
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof AppError ? error : new ValidationError(
          'Failed to cancel payment',
          { cause: error }
        )
      }
    }
  }

  /**
   * Expone las propiedades del pago de forma segura.
   * @returns Copia de las propiedades
   */
  toProps(): PaymentProps {
    return { ...this.props }
  }

  /**
   * Serializa el pago a JSON excluyendo campos sensibles.
   * @returns Objeto JSON seguro
   */
  toJSONSafe(): Record<string, unknown> {
    return {
      id: this.props.id,
      merchantId: this.props.merchantId,
      chainId: this.props.chainId,
      token: this.props.token,
      amount: this.props.amount.toString(),
      decimals: this.props.decimals,
      depositAddress: this.props.depositAddress,
      status: this.props.status,
      txHash: this.props.txHash,
      confirmations: this.props.confirmations,
      requiredConf: this.props.requiredConf,
      expiresAt: this.props.expiresAt.toISOString(),
      metadata: this.props.metadata,
      createdAt: this.props.createdAt.toISOString(),
      updatedAt: this.props.updatedAt.toISOString()
    }
  }

  // Getters para acceso controlado
  get id(): string { return this.props.id }
  get merchantId(): string { return this.props.merchantId }
  get chainId(): number { return this.props.chainId }
  get token(): string { return this.props.token }
  get amount(): bigint { return this.props.amount }
  get decimals(): number { return this.props.decimals }
  get depositAddress(): string { return this.props.depositAddress }
  get status(): PaymentStatus { return this.props.status }
  get txHash(): string | undefined { return this.props.txHash }
  get confirmations(): number { return this.props.confirmations }
  get requiredConf(): number { return this.props.requiredConf }
  get expiresAt(): Date { return new Date(this.props.expiresAt) }
  get metadata(): Record<string, unknown> | undefined { 
    return this.props.metadata ? { ...this.props.metadata } : undefined 
  }
  get createdAt(): Date { return new Date(this.props.createdAt) }
  get updatedAt(): Date { return new Date(this.props.updatedAt) }
}