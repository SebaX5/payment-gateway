import type { Result } from '../../shared/types.js'
import type { NotFoundError, ConflictError, ValidationError, ExternalDependencyError, RetryableError } from '../../shared/errors.js'
import type { Payment } from './Payment.js'
import type { PaymentStatus } from './PaymentStatus.js'
import type { DomainEvent } from './PaymentEvents.js'

/**
 * Puerto para persistencia de pagos.
 */
export interface PaymentRepository {
  /**
   * Busca un pago por su ID.
   * @param id ID del pago
   * @returns Result con Payment o NotFoundError
   */
  findById(id: string): Promise<Result<Payment, NotFoundError>>

  /**
   * Busca un pago por su dirección de depósito.
   * @param address Dirección de depósito
   * @returns Result con Payment o NotFoundError
   */
  findByDepositAddress(address: string): Promise<Result<Payment, NotFoundError>>

  /**
   * Guarda un pago con bloqueo optimista opcional.
   * @param payment Pago a guardar
   * @param opts Opciones de guardado
   * @returns Result con void o error
   */
  save(
    payment: Payment,
    opts?: { expectedStatus?: PaymentStatus }
  ): Promise<Result<void, ConflictError | ValidationError>>

  /**
   * Encuentra pagos pendientes que han expirado.
   * @param now Fecha actual
   * @param limit Límite de resultados
   * @returns Lista de pagos expirados
   */
  findPendingExpired(now: Date, limit: number): Promise<Payment[]>
}

/**
 * Puerto para cola de trabajos.
 */
export interface JobQueue {
  /**
   * Encola trabajo para observar depósito.
   * @param paymentId ID del pago
   */
  enqueueObserveDeposit(paymentId: string): Promise<void>

  /**
   * Encola trabajo para confirmar pago.
   * @param paymentId ID del pago
   * @param txHash Hash de transacción
   */
  enqueueConfirmPayment(paymentId: string, txHash: string): Promise<void>

  /**
   * Encola envío de webhook.
   * @param event Evento de dominio
   */
  enqueueWebhook(event: DomainEvent): Promise<void>
}

/**
 * Puerto para envío de webhooks.
 */
export interface WebhookDispatcher {
  /**
   * Envía un evento vía webhook.
   * @param event Evento a enviar
   * @returns Result con void o error
   */
  dispatch(event: DomainEvent): Promise<Result<void, ExternalDependencyError | RetryableError>>
}

/**
 * Puerto para cliente de blockchain.
 */
export interface ChainClient {
  /**
   * Obtiene el bloque actual de una cadena.
   * @param chainId ID de la cadena
   * @returns Número de bloque actual
   */
  getCurrentBlock(chainId: number): Promise<number>

  /**
   * Obtiene el recibo de una transacción.
   * @param chainId ID de la cadena
   * @param txHash Hash de la transacción
   * @returns Result con recibo o NotFoundError
   */
  getTxReceipt(
    chainId: number,
    txHash: string
  ): Promise<Result<{ blockNumber: number }, NotFoundError>>

  /**
   * Busca transferencias ERC20 a una dirección.
   * @param params Parámetros de búsqueda
   * @returns Result con transferencia encontrada o NotFoundError
   */
  findErc20TransferTo(params: {
    chainId: number
    token: string
    to: string
    minAmount: bigint
  }): Promise<Result<{ txHash: string; amount: bigint }, NotFoundError>>
}

/**
 * Puerto para oráculo de precios (opcional).
 */
export interface PriceOracle {
  /**
   * Obtiene el precio de un token.
   * @param token Símbolo o dirección del token
   * @param chainId ID de la cadena
   * @returns Result con precio o error
   */
  getPrice(
    token: string,
    chainId: number
  ): Promise<Result<number, ExternalDependencyError>>
}