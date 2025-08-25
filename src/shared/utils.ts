import { NonEmptyArray } from './types'

/**
 * Pausa la ejecución por el tiempo especificado.
 * @param ms - Milisegundos a esperar
 * @returns Promise que se resuelve después del tiempo especificado
 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

/**
 * Ejecuta una promesa con timeout.
 * @param p - Promesa a ejecutar
 * @param ms - Timeout en milisegundos
 * @param onTimeoutMsg - Mensaje personalizado para timeout
 * @returns Promesa que se rechaza si excede el timeout
 */
export function withTimeout<T>(
  p: Promise<T>, 
  ms: number, 
  onTimeoutMsg?: string
): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error(onTimeoutMsg || `Operation timed out after ${ms}ms`)), ms)
    )
  ])
}

/**
 * Reintenta una función asíncrona con backoff exponencial.
 * Fórmula de backoff: min(baseMs * (2^attempt) * (jitter ? random(0.5-1.5) : 1), maxMs)
 * @param fn - Función a reintentar
 * @param opts - Opciones de reintento
 * @returns Resultado de la función o lanza el último error
 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  opts: {
    retries: number
    baseMs?: number
    maxMs?: number
    jitter?: boolean
    isRetryable?: (e: unknown) => boolean
    signal?: AbortSignal
  }
): Promise<T> {
  const {
    retries,
    baseMs = 1000,
    maxMs = 30000,
    jitter = true,
    isRetryable = () => true,
    signal
  } = opts

  let lastError: unknown
  
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) {
      throw new Error('Operation aborted')
    }
    
    try {
      return await fn()
    } catch (error) {
      lastError = error
      
      if (attempt === retries || !isRetryable(error)) {
        throw error
      }
      
      // Calcular delay con backoff exponencial
      let delay = Math.min(baseMs * Math.pow(2, attempt), maxMs)
      
      if (jitter) {
        // Full jitter: multiply by random factor between 0.5 and 1.5
        delay *= 0.5 + Math.random()
      }
      
      await sleep(Math.floor(delay))
    }
  }
  
  throw lastError
}

/**
 * Normaliza una cadena CSV eliminando espacios y duplicados.
 * @param input - String CSV a normalizar
 * @returns Array de strings únicos preservando orden
 */
export function normalizeCsv(input: string): string[] {
  if (!input.trim()) return []
  
  const items = input.split(',').map(item => item.trim()).filter(Boolean)
  return [...new Set(items)]
}

/**
 * Normaliza un símbolo a formato estándar.
 * @param input - Símbolo a normalizar
 * @returns Símbolo en mayúsculas sin espacios
 */
export function normalizeSymbol(input: string): string {
  return input.trim().toUpperCase()
}

/**
 * Convierte string decimal a BigInt considerando decimales.
 * @param decimal - String decimal (ej: "123.456")
 * @param decimals - Número de decimales a considerar
 * @returns BigInt representando el valor escalado
 */
export function decimalStringToBigInt(decimal: string, decimals: number): bigint {
  const trimmed = decimal.trim()
  if (!/^\d*\.?\d*$/.test(trimmed)) {
    throw new Error(`Invalid decimal format: '${decimal}'`)
  }
  
  const [integer = '0', fractional = ''] = trimmed.split('.')
  const paddedFractional = fractional.padEnd(decimals, '0').slice(0, decimals)
  const fullString = integer + paddedFractional
  
  return BigInt(fullString || '0')
}

/**
 * Convierte BigInt a string decimal.
 * @param value - BigInt a convertir
 * @param decimals - Número de decimales
 * @returns String decimal formateado
 */
export function bigIntToDecimalString(value: bigint, decimals: number): string {
  const str = value.toString()
  
  if (decimals === 0) {
    return str
  }
  
  const padded = str.padStart(decimals + 1, '0')
  const integerPart = padded.slice(0, -decimals) || '0'
  const fractionalPart = padded.slice(-decimals)
  
  // Remover ceros trailing de la parte fraccionaria
  const trimmedFractional = fractionalPart.replace(/0+$/, '')
  
  return trimmedFractional ? `${integerPart}.${trimmedFractional}` : integerPart
}

/**
 * Crea un limitador de concurrencia con cola interna.
 * @param limit - Número máximo de operaciones concurrentes
 * @returns Ejecutor con control de concurrencia
 */
export function pLimit(limit: number): {
  <T>(fn: () => Promise<T>): Promise<T>
  pendingCount(): number
  activeCount(): number
} {
  if (limit <= 0) {
    throw new Error('Limit must be positive')
  }
  
  const queue: Array<() => void> = []
  let activeCount = 0
  
  const tryNext = (): void => {
    if (activeCount < limit && queue.length > 0) {
      activeCount++
      const next = queue.shift()!
      next()
    }
  }
  
  const executor = <T>(fn: () => Promise<T>): Promise<T> => {
    return new Promise<T>((resolve, reject) => {
      const run = async (): Promise<void> => {
        try {
          const result = await fn()
          resolve(result)
        } catch (error) {
          reject(error)
        } finally {
          activeCount--
          tryNext()
        }
      }
      
      queue.push(run)
      tryNext()
    })
  }
  
  executor.pendingCount = (): number => queue.length
  executor.activeCount = (): number => activeCount
  
  return executor
}

/**
 * Verifica que un array no esté vacío y lo tipifica como NonEmptyArray.
 * @param arr - Array a verificar
 * @param msg - Mensaje de error personalizado
 * @returns Array tipificado como no vacío
 * @throws Error si el array está vacío
 */
export function assertNonEmpty<T>(
  arr: readonly T[], 
  msg?: string
): NonEmptyArray<T> {
  if (arr.length === 0) {
    throw new Error(msg || 'Array cannot be empty')
  }
  return arr as NonEmptyArray<T>
}