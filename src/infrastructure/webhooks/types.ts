import type { Result } from '../../shared/types.js';
import { NotFoundError } from '../../shared/errors.js';

/**
 * Destino de webhook con credenciales
 */
export interface WebhookTarget {
  merchantId: string;
  url: string;
  secret: string;
}

/**
 * Resuelve destinos de webhook por merchantId
 */
export interface WebhookTargetResolver {
  resolve(merchantId: string): Promise<Result<WebhookTarget, NotFoundError>>;
}

/**
 * Resultado de entrega de webhook
 */
export interface DeliveryResult {
  status: number;
  ok: boolean;
  retryable: boolean;
}

/**
 * Constantes de cabeceras HTTP
 */
export const HDR_SIGNATURE = 'X-Pay-Signature' as const;
export const HDR_EVENT_ID = 'X-Pay-Event-Id' as const;
export const HDR_EVENT_TYPE = 'X-Pay-Event-Type' as const;
export const HDR_USER_AGENT = 'User-Agent' as const;

/**
 * Tipo utilitario para valores serializables en JSON
 */
export type Serializable = 
  | string 
  | number 
  | boolean 
  | null 
  | { [key: string]: Serializable } 
  | Serializable[];

/**
 * Cuerpo del webhook enviado al merchant
 */
export interface WebhookBody {
  id: string;
  type: string;
  occurredAt: string;
  merchantId: string;
  chainId: number;
  paymentId: string;
  data: Record<string, Serializable>;
}