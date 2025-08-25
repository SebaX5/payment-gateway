import { AppError } from '../../shared/errors.js'

/**
 * Estados válidos de un pago en el sistema.
 */
export type PaymentStatus = 
  | 'PENDING'    // Pago creado, esperando depósito
  | 'OBSERVED'   // Depósito detectado, esperando confirmaciones
  | 'CONFIRMED'  // Pago confirmado con suficientes confirmaciones
  | 'EXPIRED'    // Pago expirado sin completarse
  | 'FAILED'     // Pago falló durante el proceso
  | 'CANCELED'   // Pago cancelado manualmente

/**
 * Mapa de transiciones válidas entre estados.
 */
const VALID_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ['OBSERVED', 'EXPIRED', 'CANCELED'],
  OBSERVED: ['CONFIRMED', 'FAILED', 'EXPIRED'],
  CONFIRMED: [], // Estado final
  EXPIRED: [], // Estado final
  FAILED: [], // Estado final
  CANCELED: [] // Estado final
}

/**
 * Verifica si una transición de estado es válida.
 * @param from Estado origen
 * @param to Estado destino
 * @returns true si la transición es válida
 */
export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to)
}

/**
 * Valida una transición de estado y lanza error si es inválida.
 * @param from Estado origen
 * @param to Estado destino
 * @throws InvalidStatusTransitionError si la transición es inválida
 */
export function assertTransition(from: PaymentStatus, to: PaymentStatus): void {
  if (!canTransition(from, to)) {
    throw new InvalidStatusTransitionError(
      `Cannot transition from ${from} to ${to}`,
      { from, to }
    )
  }
}

/**
 * Error lanzado cuando se intenta una transición de estado inválida.
 */
export class InvalidStatusTransitionError extends AppError {
  constructor(message: string, details: { from: PaymentStatus; to: PaymentStatus }) {
    super(message, 'status_transition_forbidden', { details })
  }
}