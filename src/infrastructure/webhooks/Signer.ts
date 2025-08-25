import { 
  computeHmacSha256, 
  buildSignedHeader, 
  verifySignedPayload 
} from '../../shared/crypto.js';
import { Result, success, failure } from '../../shared/types.js';
import { ValidationError, UnauthorizedError } from '../../shared/errors.js';
import { HDR_EVENT_ID, HDR_EVENT_TYPE, HDR_USER_AGENT } from './types.js';

/**
 * Construye la cabecera de firma HMAC para webhook
 * @param payload Cuerpo del webhook como string
 * @param secret Secreto HMAC del merchant
 * @param now Timestamp Unix en segundos
 * @returns Cabecera de firma en formato "t=<unix>, v1=<hex>"
 */
export function buildSignatureHeader(payload: string, secret: string, now: number): string {
  if (!payload) {
    throw new ValidationError('payload is required for signature');
  }
  if (!secret?.trim()) {
    throw new ValidationError('secret is required for signature');
  }
  if (!Number.isInteger(now) || now <= 0) {
    throw new ValidationError('now must be a positive integer timestamp');
  }

  const hex = computeHmacSha256(payload, secret);
  return buildSignedHeader(now, hex);
}

/**
 * Genera User-Agent por defecto para webhooks
 * @param pkgName Nombre del paquete
 * @param version Versión del paquete
 * @returns User-Agent string
 */
export function defaultUserAgent(pkgName = 'payment-gateway', version = '1.0.0'): string {
  return `${pkgName}/${version} (+webhooks)`;
}

/**
 * Verifica firma de webhook entrante
 * @param params Parámetros de verificación
 * @returns Resultado de la verificación
 */
export function verifyIncoming(params: {
  payload: string;
  header: string;
  secret: string;
  toleranceSeconds: number;
}): Result<void, ValidationError | UnauthorizedError> {
  const { payload, header, secret, toleranceSeconds } = params;

  if (!payload) {
    return failure(new ValidationError('payload is required for verification'));
  }
  if (!header?.trim()) {
    return failure(new ValidationError('signature header is required'));
  }
  if (!secret?.trim()) {
    return failure(new ValidationError('secret is required for verification'));
  }
  if (!Number.isInteger(toleranceSeconds) || toleranceSeconds < 0) {
    return failure(new ValidationError('toleranceSeconds must be a non-negative integer'));
  }

  return verifySignedPayload(payload, header, secret, toleranceSeconds);
}

/**
 * Construye cabeceras adicionales para eventos
 * @param eventId ID del evento
 * @param eventType Tipo del evento
 * @param userAgent User-Agent string
 * @returns Objeto con cabeceras del evento
 */
export function eventHeaders(
  eventId: string, 
  eventType: string, 
  userAgent: string
): Record<string, string> {
  if (!eventId?.trim()) {
    throw new ValidationError('eventId is required for event headers');
  }
  if (!eventType?.trim()) {
    throw new ValidationError('eventType is required for event headers');
  }
  if (!userAgent?.trim()) {
    throw new ValidationError('userAgent is required for event headers');
  }

  return {
    [HDR_EVENT_ID]: eventId.trim(),
    [HDR_EVENT_TYPE]: eventType.trim(),
    [HDR_USER_AGENT]: userAgent.trim()
  };
}