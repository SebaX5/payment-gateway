/**
 * Clase base para todos los errores operacionales de la aplicación.
 * Proporciona estructura consistente y serialización segura.
 */
export class AppError extends Error {
  public readonly name: string
  public readonly code: string
  public readonly isOperational: boolean
  public readonly cause?: Error
  public readonly details?: Record<string, unknown>

  constructor(
    message: string,
    code: string,
    options: {
      cause?: Error
      details?: Record<string, unknown>
      isOperational?: boolean
    } = {}
  ) {
    super(message)
    this.name = this.constructor.name
    this.code = code
    this.isOperational = options.isOperational ?? true
    this.cause = options.cause
    this.details = options.details

    Error.captureStackTrace?.(this, this.constructor)
  }

  /**
   * Serializa el error a un objeto JSON seguro.
   * Excluye información sensible como stack traces en producción.
   */
  toJSON(): Record<string, unknown> {
    const includeStack = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test'
    
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      isOperational: this.isOperational,
      details: this.details,
      ...(includeStack && { stack: this.stack }),
      ...(this.cause && { cause: this.cause.message })
    }
  }
}

/**
 * Error de validación para datos de entrada inválidos.
 */
export class ValidationError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', { details })
  }
}

/**
 * Error cuando un recurso solicitado no existe.
 */
export class NotFoundError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'NOT_FOUND', { details })
  }
}

/**
 * Error de conflicto, típicamente por recursos duplicados.
 */
export class ConflictError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'CONFLICT', { details })
  }
}

/**
 * Error de autenticación fallida.
 */
export class UnauthorizedError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'UNAUTHORIZED', { details })
  }
}

/**
 * Error de autorización insuficiente.
 */
export class ForbiddenError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'FORBIDDEN', { details })
  }
}

/**
 * Error por exceso de solicitudes (rate limiting).
 */
export class TooManyRequestsError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'TOO_MANY_REQUESTS', { details })
  }
}

/**
 * Error por falla en dependencia externa.
 */
export class ExternalDependencyError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'EXTERNAL_DEPENDENCY_ERROR', { details })
  }
}

/**
 * Error que indica que la operación puede reintentarse.
 */
export class RetryableError extends AppError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'RETRYABLE_ERROR', { details })
  }
}

/**
 * Mapeo de códigos de error a códigos de estado HTTP.
 */
const defaultHttpStatusByCode: Record<string, number> = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  TOO_MANY_REQUESTS: 429,
  EXTERNAL_DEPENDENCY_ERROR: 502,
  RETRYABLE_ERROR: 503
}

/**
 * Convierte un valor desconocido en un AppError manejable.
 * @param err - El valor a convertir
 * @param fallbackCode - Código a usar si no se puede determinar
 * @returns AppError equivalente
 */
export function wrapUnknown(err: unknown, fallbackCode: string): AppError {
  if (err instanceof AppError) {
    return err
  }
  
  if (err instanceof Error) {
    return new AppError(err.message, fallbackCode, { cause: err })
  }
  
  const message = typeof err === 'string' ? err : 'Unknown error occurred'
  return new AppError(message, fallbackCode)
}

/**
 * Extrae un código de error estable de cualquier valor.
 * @param err - El error a analizar
 * @returns Código de error como string
 */
export function errorCodeOf(err: unknown): string {
  if (err instanceof AppError) {
    return err.code
  }
  
  if (err instanceof Error) {
    return err.name.toUpperCase().replace(/ERROR$/, '') || 'UNKNOWN_ERROR'
  }
  
  return 'UNKNOWN_ERROR'
}

/**
 * Determina si un error es reintentable.
 * @param err - El error a evaluar
 * @returns true si el error permite reintentos
 */
export function isRetryable(err: unknown): boolean {
  if (err instanceof RetryableError || err instanceof ExternalDependencyError) {
    return true
  }
  
  if (err instanceof AppError) {
    return err.code === 'RETRYABLE_ERROR' || err.code === 'EXTERNAL_DEPENDENCY_ERROR'
  }
  
  return false
}

/**
 * Extrae un mensaje de error seguro de cualquier valor.
 * @param err - El error del cual extraer el mensaje
 * @returns Mensaje de error legible
 */
export function safeMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message
  }
  
  if (typeof err === 'string') {
    return err
  }
  
  return 'An unknown error occurred'
}

/**
 * Convierte un AppError a código de estado HTTP apropiado.
 * @param err - El AppError a convertir
 * @returns Código de estado HTTP
 */
export function errorToHttpStatus(err: AppError): number {
  return defaultHttpStatusByCode[err.code] ?? 500
}