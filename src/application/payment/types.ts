import type { PaymentStatus } from '../../domain/payment/index.js'

/**
 * Interfaz para obtener tiempo actual (testeable).
 */
export interface Clock {
  now(): Date
}

/**
 * Interfaz para generar UUIDs (testeable).
 */
export interface Uuid {
  v7(): string
}

/**
 * Política de coincidencia de montos.
 */
export interface AmountMatchPolicy {
  readonly type: 'exact' | 'minimum'
}

/**
 * Política de expiración de pagos.
 */
export interface ExpirationPolicy {
  readonly minTtlMinutes: number
  readonly maxTtlMinutes: number
  readonly defaultTtlMinutes: number
}

/**
 * Configuración de cadena simplificada.
 */
export interface ChainConfig {
  readonly chainId: number
  readonly name: string
  readonly nativeToken: string
  readonly allowedTokens: string[]
}

// === DTOs de entrada ===

/**
 * Entrada para crear un intent de pago.
 */
export interface CreatePaymentIntentInput {
  readonly merchantId: string
  readonly chainId: number
  readonly token: string
  readonly amount: string // Cantidad en formato decimal
  readonly decimals: number
  readonly depositAddress: string
  readonly requiredConf: number
  readonly ttlMinutes?: number
  readonly metadata?: Record<string, unknown>
}

/**
 * Entrada para obtener un pago.
 */
export interface GetPaymentInput {
  readonly paymentId: string
}

/**
 * Entrada para observar depósito.
 */
export interface ObserveDepositInput {
  readonly paymentId: string
}

/**
 * Entrada para confirmar pago.
 */
export interface ConfirmPaymentInput {
  readonly paymentId: string
}

/**
 * Entrada para expirar pagos pendientes.
 */
export interface ExpirePendingPaymentsInput {
  readonly limit?: number
}

/**
 * Entrada para despachar webhook.
 */
export interface DispatchWebhookInput {
  readonly eventId: string
  readonly eventType: string
  readonly paymentId: string
  readonly merchantId: string
  readonly chainId: number
  readonly occurredAt: string // ISO string
  readonly data: Record<string, unknown>
}

// === DTOs de salida ===

/**
 * Vista segura de un pago para APIs.
 */
export interface PaymentView {
  readonly id: string
  readonly merchantId: string
  readonly chainId: number
  readonly token: string
  readonly amount: string // Cantidad legible
  readonly decimals: number
  readonly depositAddress: string
  readonly status: PaymentStatus
  readonly txHash?: string
  readonly confirmations: number
  readonly requiredConf: number
  readonly expiresAt: string // ISO string
  readonly metadata?: Record<string, unknown>
  readonly createdAt: string // ISO string
  readonly updatedAt: string // ISO string
}

/**
 * Salida de crear intent de pago.
 */
export interface CreatePaymentIntentOutput {
  readonly payment: PaymentView
  readonly expiresAt: string // ISO string
}

/**
 * Salida de expirar pagos.
 */
export interface ExpirePendingPaymentsOutput {
  readonly expiredIds: string[]
}

// === Mapeadores y utilidades ===

/**
 * Convierte una entidad Payment a PaymentView.
 * @param payment Entidad de dominio
 * @returns Vista segura para API
 */
export function toPaymentView(payment: { toJSONSafe(): Record<string, unknown> }): PaymentView {
  const json = payment.toJSONSafe()
  
  return {
    id: json.id as string,
    merchantId: json.merchantId as string,
    chainId: json.chainId as number,
    token: json.token as string,
    amount: json.amount as string,
    decimals: json.decimals as number,
    depositAddress: json.depositAddress as string,
    status: json.status as PaymentStatus,
    txHash: json.txHash as string | undefined,
    confirmations: json.confirmations as number,
    requiredConf: json.requiredConf as number,
    expiresAt: json.expiresAt as string,
    metadata: json.metadata as Record<string, unknown> | undefined,
    createdAt: json.createdAt as string,
    updatedAt: json.updatedAt as string
  }
}

/**
 * Normaliza símbolo de token.
 * @param token Símbolo o dirección
 * @returns Token normalizado
 */
export function normalizeToken(token: string): string {
  return token.trim().toUpperCase()
}

/**
 * Convierte cantidad decimal a bigint.
 * @param amount Cantidad como string decimal
 * @param decimals Número de decimales
 * @returns Cantidad en unidad mínima
 */
export function parseAmount(amount: string, decimals: number): bigint {
  const normalized = amount.trim()
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    throw new Error(`Invalid amount format: ${amount}`)
  }
  
  const [integer, fractional = ''] = normalized.split('.')
  const paddedFractional = fractional.padEnd(decimals, '0').slice(0, decimals)
  const fullInteger = integer + paddedFractional
  
  return BigInt(fullInteger)
}

/**
 * Convierte bigint a cantidad legible.
 * @param amount Cantidad en unidad mínima
 * @param decimals Número de decimales
 * @returns Cantidad como string decimal
 */
export function formatAmount(amount: bigint, decimals: number): string {
  const str = amount.toString().padStart(decimals + 1, '0')
  const integer = str.slice(0, -decimals) || '0'
  const fractional = str.slice(-decimals)
  
  if (decimals === 0) return integer
  
  const trimmed = fractional.replace(/0+$/, '')
  return trimmed ? `${integer}.${trimmed}` : integer
}

// === Políticas por defecto ===

/**
 * Política de coincidencia exacta de montos.
 */
export const EXACT_AMOUNT_POLICY: AmountMatchPolicy = {
  type: 'exact'
}

/**
 * Política de monto mínimo.
 */
export const MINIMUM_AMOUNT_POLICY: AmountMatchPolicy = {
  type: 'minimum'
}

/**
 * Política de expiración por defecto.
 */
export const DEFAULT_EXPIRATION_POLICY: ExpirationPolicy = {
  minTtlMinutes: 5,
  maxTtlMinutes: 1440, // 24 horas
  defaultTtlMinutes: 60 // 1 hora
}