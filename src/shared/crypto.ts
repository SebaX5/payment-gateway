import { createHmac, randomBytes, timingSafeEqual as nodeTimingSafeEqual } from 'node:crypto'
import { ValidationError, UnauthorizedError } from './errors'
import { Result, Ok, Err } from './types'

/**
 * Calcula HMAC-SHA256 de un payload con una clave secreta.
 * @param payload - Datos a firmar
 * @param secret - Clave secreta para HMAC
 * @returns Firma HMAC en hexadecimal minúsculas
 */
export function computeHmacSha256(payload: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex')
}

/**
 * Construye header de firma con timestamp y signature.
 * @param timestamp - Timestamp Unix en segundos
 * @param signatureHex - Firma en hexadecimal
 * @returns Header formateado como "t=<unix>,v1=<hex>"
 */
export function buildSignedHeader(timestamp: number, signatureHex: string): string {
  return `t=${timestamp},v1=${signatureHex}`
}

/**
 * Verifica la validez de un payload firmado con HMAC.
 * @param options - Configuración de verificación
 * @returns Result indicando éxito o tipo de falla
 */
export function verifySignedPayload(options: {
  payload: string
  header: string
  secret: string
  toleranceSeconds: number
}): Result<void, ValidationError | UnauthorizedError> {
  const { payload, header, secret, toleranceSeconds } = options
  
  // Parsear header
  const headerMatch = header.match(/^t=(\d+),v1=([a-f0-9]+)$/)
  if (!headerMatch) {
    return Err(new ValidationError('Invalid signature header format'))
  }
  
  const [, timestampStr, providedSignature] = headerMatch
  const timestamp = parseInt(timestampStr, 10)
  
  // Verificar ventana temporal
  const now = Math.floor(Date.now() / 1000)
  if (Math.abs(now - timestamp) > toleranceSeconds) {
    return Err(new UnauthorizedError('Signature timestamp outside tolerance window'))
  }
  
  // Calcular firma esperada
  const signedPayload = `${timestamp}.${payload}`
  const expectedSignature = computeHmacSha256(signedPayload, secret)
  
  // Comparación timing-safe
  if (!timingSafeEqual(providedSignature, expectedSignature)) {
    return Err(new UnauthorizedError('Invalid signature'))
  }
  
  return Ok(undefined)
}

/**
 * Comparación de strings resistente a ataques de timing.
 * @param a - Primer string a comparar
 * @param b - Segundo string a comparar
 * @returns true si los strings son idénticos
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false
  }
  
  const bufferA = Buffer.from(a, 'utf8')
  const bufferB = Buffer.from(b, 'utf8')
  
  return nodeTimingSafeEqual(bufferA, bufferB)
}

/**
 * Genera un nonce aleatorio alfanumérico.
 * @param length - Longitud del nonce (default: 32)
 * @returns String aleatorio alfanumérico
 */
export function randomNonce(length: number = 32): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = randomBytes(length)
  
  let result = ''
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length]
  }
  
  return result
}

/**
 * Genera un UUID v7 basado en timestamp con componente aleatorio.
 * Estrategia: timestamp de 48 bits + 12 bits aleatorios + 62 bits aleatorios.
 * @returns UUID v7 como string
 */
export function uuidV7(): string {
  const timestamp = Date.now()
  const randomA = randomBytes(2)
  const randomB = randomBytes(8)
  
  // 48-bit timestamp
  const timestampHex = timestamp.toString(16).padStart(12, '0')
  
  // Version (4 bits) + 12 random bits
  const versionAndRandom = (0x7000 | (randomA.readUInt16BE(0) & 0x0fff)).toString(16)
  
  // Variant (2 bits) + 62 random bits
  randomB[0] = (randomB[0] & 0x3f) | 0x80
  const variantAndRandom = randomB.toString('hex')
  
  return [
    timestampHex.slice(0, 8),
    timestampHex.slice(8, 12),
    versionAndRandom,
    variantAndRandom.slice(0, 4),
    variantAndRandom.slice(4, 16)
  ].join('-')
}

/**
 * Convierte string o Uint8Array a Base64.
 * @param input - Datos a codificar
 * @returns String en Base64
 */
export function toBase64(input: string | Uint8Array): string {
  if (typeof input === 'string') {
    return Buffer.from(input, 'utf8').toString('base64')
  }
  return Buffer.from(input).toString('base64')
}

/**
 * Decodifica string Base64 a Uint8Array.
 * @param b64 - String en Base64
 * @returns Bytes decodificados
 */
export function fromBase64(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'))
}

/**
 * Convierte Uint8Array a string hexadecimal.
 * @param bytes - Bytes a convertir
 * @returns String hexadecimal en minúsculas
 */
export function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('hex')
}

/**
 * Convierte string hexadecimal a Uint8Array.
 * @param hex - String hexadecimal
 * @returns Bytes decodificados
 */
export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) {
    throw new Error('Hex string must have even length')
  }
  return new Uint8Array(Buffer.from(hex, 'hex'))
}