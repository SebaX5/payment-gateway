import type { WebhookDispatcher, DomainEvent } from '../../domain/payment/index.js';
import { Result, success, failure } from '../../shared/types.js';
import { 
  AppError, 
  ExternalDependencyError, 
  RetryableError, 
  ValidationError,
  wrapUnknown 
} from '../../shared/errors.js';
import type { 
  WebhookTargetResolver, 
  WebhookTarget, 
  WebhookBody, 
  HttpClient,
  Serializable 
} from './types.js';
import { HDR_SIGNATURE } from './types.js';
import { buildSignatureHeader, eventHeaders, defaultUserAgent } from './Signer.js';

/**
 * Dependencias del dispatcher de webhooks
 */
export interface HttpWebhookDispatcherDeps {
  resolver: WebhookTargetResolver;
  http: HttpClient;
  userAgent?: string;
  clock?: { now(): Date };
  maxBodyBytes?: number;
  timeoutMs?: number;
}

/**
 * Implementación HTTP del dispatcher de webhooks
 */
export class HttpWebhookDispatcher implements WebhookDispatcher {
  private readonly resolver: WebhookTargetResolver;
  private readonly http: HttpClient;
  private readonly userAgent: string;
  private readonly clock: { now(): Date };
  private readonly maxBodyBytes: number;
  private readonly timeoutMs: number;

  constructor(deps: HttpWebhookDispatcherDeps) {
    if (!deps.resolver) {
      throw new ValidationError('resolver is required for webhook dispatcher');
    }
    if (!deps.http) {
      throw new ValidationError('http client is required for webhook dispatcher');
    }

    this.resolver = deps.resolver;
    this.http = deps.http;
    this.userAgent = deps.userAgent || defaultUserAgent();
    this.clock = deps.clock || { now: () => new Date() };
    this.maxBodyBytes = deps.maxBodyBytes || 128 * 1024; // 128 KiB
    this.timeoutMs = deps.timeoutMs || 5000; // 5 segundos
  }

  /**
   * Despacha evento de dominio como webhook
   * @param event Evento de dominio
   * @returns Resultado de la operación
   */
  async dispatch(event: DomainEvent): Promise<Result<void, AppError>> {
    try {
      // Validar evento
      if (!event) {
        return failure(new ValidationError('event is required for webhook dispatch'));
      }
      if (!event.id?.trim()) {
        return failure(new ValidationError('event.id is required'));
      }
      if (!event.type?.trim()) {
        return failure(new ValidationError('event.type is required'));
      }
      if (!event.merchantId?.trim()) {
        return failure(new ValidationError('event.merchantId is required'));
      }

      // Resolver destino
      const targetResult = await this.resolver.resolve(event.merchantId);
      if (!targetResult.ok) {
        return failure(new ExternalDependencyError(
          `Webhook target not found for merchant ${event.merchantId}`,
          { merchantId: event.merchantId, eventId: event.id }
        ));
      }

      const target = targetResult.value;
      
      // Construir cuerpo del webhook
      const body = this.buildWebhookBody(event);
      const bodyJson = this.serializeBody(body);
      
      // Firmar payload
      const now = Math.floor(this.clock.now().getTime() / 1000);
      const signatureHeader = buildSignatureHeader(bodyJson, target.secret, now);
      
      // Construir cabeceras
      const headers = {
        [HDR_SIGNATURE]: signatureHeader,
        ...eventHeaders(event.id, event.type, this.userAgent)
      };
      
      // Enviar webhook
      const response = await this.http.postJson(
        target.url, 
        bodyJson, 
        headers, 
        this.timeoutMs
      );
      
      // Mapear respuesta a resultado
      return this.mapResponse(response, event.merchantId, event.id);
      
    } catch (error) {
      return this.handleError(error, event?.merchantId, event?.id);
    }
  }

  /**
   * Construye el cuerpo del webhook desde el evento
   */
  private buildWebhookBody(event: DomainEvent): WebhookBody {
    return {
      id: event.id,
      type: event.type,
      occurredAt: event.occurredAt.toISOString(),
      merchantId: event.merchantId,
      chainId: event.chainId,
      paymentId: event.paymentId,
      data: this.extractEventData(event)
    };
  }

  /**
   * Extrae datos serializables del evento
   */
  private extractEventData(event: DomainEvent): Record<string, Serializable> {
    const data: Record<string, Serializable> = {};
    
    // Copiar campos del evento, excluyendo internos
    for (const [key, value] of Object.entries(event)) {
      if (this.isSerializableField(key, value)) {
        data[key] = this.convertToSerializable(value);
      }
    }
    
    return data;
  }

  /**
   * Verifica si un campo es serializable
   */
  private isSerializableField(key: string, value: unknown): boolean {
    // Excluir campos internos y no serializables
    if (key.startsWith('_') || key === 'stack' || key === 'constructor') {
      return false;
    }
    
    return value !== undefined && typeof value !== 'function';
  }

  /**
   * Convierte valor a tipo serializable
   */
  private convertToSerializable(value: unknown): Serializable {
    if (value === null || value === undefined) {
      return null;
    }
    
    if (typeof value === 'bigint') {
      return value.toString();
    }
    
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return value;
    }
    
    if (Array.isArray(value)) {
      return value.map(item => this.convertToSerializable(item));
    }
    
    if (typeof value === 'object' && value !== null) {
      const obj: Record<string, Serializable> = {};
      for (const [k, v] of Object.entries(value)) {
        if (this.isSerializableField(k, v)) {
          obj[k] = this.convertToSerializable(v);
        }
      }
      return obj;
    }
    
    return String(value);
  }

  /**
   * Serializa cuerpo a JSON con truncamiento si es necesario
   */
  private serializeBody(body: WebhookBody): string {
    let json = JSON.stringify(body);
    
    // Truncar si supera el límite
    if (Buffer.byteLength(json, 'utf8') > this.maxBodyBytes) {
      // Truncar data y marcar como truncado
      const truncatedBody = {
        ...body,
        data: {
          ...body.data,
          truncated: true
        }
      };
      
      json = JSON.stringify(truncatedBody);
      
      // Si aún es muy grande, truncar más agresivamente
      if (Buffer.byteLength(json, 'utf8') > this.maxBodyBytes) {
        const minimalBody = {
          id: body.id,
          type: body.type,
          occurredAt: body.occurredAt,
          merchantId: body.merchantId,
          chainId: body.chainId,
          paymentId: body.paymentId,
          data: { truncated: true }
        };
        json = JSON.stringify(minimalBody);
      }
    }
    
    return json;
  }

  /**
   * Mapea respuesta HTTP a resultado
   */
  private mapResponse(
    response: { status: number; text: string }, 
    merchantId: string, 
    eventId: string
  ): Result<void, AppError> {
    const { status } = response;
    
    // 2xx = éxito
    if (status >= 200 && status < 300) {
      return success(undefined);
    }
    
    // 408, 429, 5xx = reintetable
    if (status === 408 || status === 429 || status >= 500) {
      return failure(new RetryableError(
        `Webhook delivery failed with retryable status ${status} for merchant ${merchantId}, event ${eventId}`
      ));
    }
    
    // Otros 4xx = no reintetable
    return failure(new ExternalDependencyError(
      `Webhook delivery failed with status ${status} for merchant ${merchantId}, event ${eventId}`,
      { merchantId, eventId, status }
    ));
  }

  /**
   * Maneja errores de la operación
   */
  private handleError(
    error: unknown, 
    merchantId?: string, 
    eventId?: string
  ): Result<void, AppError> {
    const context = { merchantId, eventId };
    
    if (error instanceof Error) {
      // Timeout o error de red = reintetable
      if (error.message.includes('timeout') || error.message.includes('Network error')) {
        return failure(new RetryableError(
          `Webhook delivery failed due to ${error.message.includes('timeout') ? 'timeout' : 'network error'} for merchant ${merchantId}, event ${eventId}`
        ));
      }
      
      // Otros errores = no reintetable
      return failure(new ExternalDependencyError(
        `Webhook delivery failed for merchant ${merchantId}, event ${eventId}: ${error.message}`,
        context
      ));
    }
    
    return failure(wrapUnknown(
      error, 
      `Unknown webhook delivery error for merchant ${merchantId}, event ${eventId}`
    ));
  }
}