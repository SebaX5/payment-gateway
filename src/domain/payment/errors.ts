import { AppError } from '../../shared/errors.js'

/**
 * Error cuando el monto del pago es inválido.
 */
export class InvalidAmountError extends AppError {
  constructor(message: string = 'Payment amount must be positive', details?: Record<string, unknown>) {
    super(message, 'amount_must_be_positive', { details })
  }
}

/**
 * Error cuando los decimales están fuera del rango válido.
 */
export class InvalidDecimalsError extends AppError {
  constructor(message: string = 'Decimals must be between 0 and 36', details?: Record<string, unknown>) {
    super(message, 'decimals_out_of_range', { details })
  }
}

/**
 * Error cuando la dirección de depósito es inválida.
 */
export class InvalidAddressError extends AppError {
  constructor(message: string = 'Deposit address is invalid or empty', details?: Record<string, unknown>) {
    super(message, 'deposit_address_invalid', { details })
  }
}

/**
 * Error cuando el token no está soportado.
 */
export class UnsupportedTokenError extends AppError {
  constructor(message: string = 'Token is not supported', details?: Record<string, unknown>) {
    super(message, 'token_not_allowed', { details })
  }
}

/**
 * Error cuando se intenta una transición de estado inválida.
 */
export class InvalidStatusTransitionError extends AppError {
  constructor(message: string, details: { from: string; to: string }) {
    super(message, 'status_transition_forbidden', { details })
  }
}

/**
 * Error cuando se intenta confirmar un pago ya confirmado.
 */
export class AlreadyConfirmedError extends AppError {
  constructor(message: string = 'Payment is already confirmed', details?: Record<string, unknown>) {
    super(message, 'payment_already_confirmed', { details })
  }
}

/**
 * Error cuando se opera sobre un pago expirado.
 */
export class PaymentExpiredError extends AppError {
  constructor(message: string = 'Payment has expired', details?: Record<string, unknown>) {
    super(message, 'payment_is_expired', { details })
  }
}

/**
 * Error cuando las confirmaciones disminuyen (reorganización blockchain).
 */
export class ConfirmationRegressionError extends AppError {
  constructor(message: string = 'Confirmations cannot decrease', details?: Record<string, unknown>) {
    super(message, 'confirmations_cannot_decrease', { details })
  }
}