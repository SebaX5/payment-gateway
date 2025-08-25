import { generateUuidV7 } from '../../shared/crypto.js'
import type { Payment } from './Payment.js'

/**
 * Evento base del dominio con propiedades comunes.
 */
export interface DomainEvent {
  readonly eventId: string
  readonly type: string
  readonly occurredAt: Date
  readonly paymentId: string
  readonly merchantId: string
  readonly chainId: number
}

/**
 * Evento emitido cuando se crea un nuevo pago.
 */
export interface PaymentCreated extends DomainEvent {
  readonly type: 'PaymentCreated'
  readonly amount: bigint
  readonly token: string
  readonly decimals: number
  readonly depositAddress: string
  readonly expiresAt: Date
}

/**
 * Evento emitido cuando se observa un depósito.
 */
export interface DepositObserved extends DomainEvent {
  readonly type: 'DepositObserved'
  readonly txHash: string
  readonly receivedAmount: bigint
  readonly token: string
  readonly decimals: number
}

/**
 * Evento emitido cuando un pago se confirma.
 */
export interface PaymentConfirmed extends DomainEvent {
  readonly type: 'PaymentConfirmed'
  readonly txHash: string
  readonly confirmations: number
  readonly requiredConf: number
  readonly blockNumber?: number
}

/**
 * Evento emitido cuando un pago expira.
 */
export interface PaymentExpired extends DomainEvent {
  readonly type: 'PaymentExpired'
  readonly expiredAt: Date
}

/**
 * Evento emitido cuando un pago se cancela.
 */
export interface PaymentCanceled extends DomainEvent {
  readonly type: 'PaymentCanceled'
  readonly reason?: string
  readonly canceledAt: Date
}

/**
 * Unión discriminada de todos los eventos de pago.
 */
export type PaymentEvent = 
  | PaymentCreated
  | DepositObserved
  | PaymentConfirmed
  | PaymentExpired
  | PaymentCanceled

/**
 * Crea un evento PaymentCreated.
 */
export function makePaymentCreated(payment: Payment): PaymentCreated {
  const props = payment.toProps()
  return {
    eventId: generateUuidV7(),
    type: 'PaymentCreated',
    occurredAt: new Date(),
    paymentId: props.id,
    merchantId: props.merchantId,
    chainId: props.chainId,
    amount: props.amount,
    token: props.token,
    decimals: props.decimals,
    depositAddress: props.depositAddress,
    expiresAt: props.expiresAt
  }
}

/**
 * Crea un evento DepositObserved.
 */
export function makeDepositObserved(
  payment: Payment,
  txHash: string,
  receivedAmount: bigint
): DepositObserved {
  const props = payment.toProps()
  return {
    eventId: generateUuidV7(),
    type: 'DepositObserved',
    occurredAt: new Date(),
    paymentId: props.id,
    merchantId: props.merchantId,
    chainId: props.chainId,
    txHash,
    receivedAmount,
    token: props.token,
    decimals: props.decimals
  }
}

/**
 * Crea un evento PaymentConfirmed.
 */
export function makePaymentConfirmed(
  payment: Payment,
  blockNumber?: number
): PaymentConfirmed {
  const props = payment.toProps()
  return {
    eventId: generateUuidV7(),
    type: 'PaymentConfirmed',
    occurredAt: new Date(),
    paymentId: props.id,
    merchantId: props.merchantId,
    chainId: props.chainId,
    txHash: props.txHash!,
    confirmations: props.confirmations,
    requiredConf: props.requiredConf,
    blockNumber
  }
}

/**
 * Crea un evento PaymentExpired.
 */
export function makePaymentExpired(payment: Payment): PaymentExpired {
  const props = payment.toProps()
  return {
    eventId: generateUuidV7(),
    type: 'PaymentExpired',
    occurredAt: new Date(),
    paymentId: props.id,
    merchantId: props.merchantId,
    chainId: props.chainId,
    expiredAt: new Date()
  }
}

/**
 * Crea un evento PaymentCanceled.
 */
export function makePaymentCanceled(
  payment: Payment,
  reason?: string
): PaymentCanceled {
  const props = payment.toProps()
  return {
    eventId: generateUuidV7(),
    type: 'PaymentCanceled',
    occurredAt: new Date(),
    paymentId: props.id,
    merchantId: props.merchantId,
    chainId: props.chainId,
    reason,
    canceledAt: new Date()
  }
}