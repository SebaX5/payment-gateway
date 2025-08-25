import pino from 'pino'

/**
 * Interfaz estándar para logging estructurado.
 * Proporciona métodos para diferentes niveles de log y creación de contextos.
 */
export interface Logger {
  fatal(msg: string, ...args: unknown[]): void
  fatal(obj: object, msg?: string, ...args: unknown[]): void
  
  error(msg: string, ...args: unknown[]): void
  error(obj: object, msg?: string, ...args: unknown[]): void
  
  warn(msg: string, ...args: unknown[]): void
  warn(obj: object, msg?: string, ...args: unknown[]): void
  
  info(msg: string, ...args: unknown[]): void
  info(obj: object, msg?: string, ...args: unknown[]): void
  
  debug(msg: string, ...args: unknown[]): void
  debug(obj: object, msg?: string, ...args: unknown[]): void
  
  trace(msg: string, ...args: unknown[]): void
  trace(obj: object, msg?: string, ...args: unknown[]): void
  
  child(bindings: Record<string, unknown>): Logger
}

/**
 * Crea una instancia de logger configurada con opciones específicas.
 * @param opts - Configuración del logger
 * @returns Instancia de logger configurada
 */
export function createLogger(opts: {
  level: string
  name?: string
  baseBindings?: Record<string, unknown>
  redact?: (string | RegExp)[]
}): Logger {
  const { level, name, baseBindings = {}, redact = [] } = opts
  
  // Campos sensibles por defecto
  const defaultRedactFields = [
    'authorization',
    'apiKey', 
    'password',
    'webhookSecret',
    'token',
    'secret',
    'key'
  ]
  
  const pinoLogger = pino({
    level,
    name,
    base: baseBindings,
    redact: [...defaultRedactFields, ...redact],
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
      // Limitar profundidad de objetos grandes
      req: (req) => {
        if (!req || typeof req !== 'object') return req
        return {
          method: req.method,
          url: req.url,
          headers: req.headers,
          remoteAddress: req.remoteAddress,
          remotePort: req.remotePort
        }
      },
      res: (res) => {
        if (!res || typeof res !== 'object') return res
        return {
          statusCode: res.statusCode,
          headers: res.headers
        }
      }
    },
    formatters: {
      // Preservar traceId y spanId si están presentes
      bindings: (bindings) => {
        const { pid, hostname, ...rest } = bindings
        return rest
      }
    }
  })
  
  return pinoLogger as Logger
}

// Estado global del logger
let globalLogger: Logger | null = null

/**
 * Establece el logger global para toda la aplicación.
 * @param logger - Instancia de logger a usar globalmente
 */
export function setGlobalLogger(logger: Logger): void {
  globalLogger = logger
}

/**
 * Obtiene el logger global configurado.
 * @returns Logger global
 * @throws Error si no se ha configurado un logger global
 */
export function getLogger(): Logger {
  if (!globalLogger) {
    throw new Error(
      'Global logger not initialized. Call setGlobalLogger() first.'
    )
  }
  return globalLogger
}

/**
 * Verifica si existe un logger global configurado.
 * @returns true si hay un logger global disponible
 */
export function hasLogger(): boolean {
  return globalLogger !== null
}

/**
 * Ejecuta una función con contexto de logging adicional.
 * Crea un logger hijo con bindings específicos para la operación.
 * @param bindings - Contexto adicional para el logger
 * @param fn - Función a ejecutar con el contexto
 * @returns Resultado de la función
 */
export async function withRequestContext<T>(
  bindings: Record<string, unknown>,
  fn: (log: Logger) => Promise<T>
): Promise<T> {
  const logger = getLogger()
  const contextLogger = logger.child(bindings)
  return await fn(contextLogger)
}