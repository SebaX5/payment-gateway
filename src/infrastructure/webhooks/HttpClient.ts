import { ValidationError, wrapUnknown } from '../../shared/errors.js';

/**
 * Cliente HTTP para webhooks
 */
export interface HttpClient {
  /**
   * Envía POST con JSON y timeout
   * @param url URL de destino
   * @param body Cuerpo JSON como string
   * @param headers Cabeceras HTTP
   * @param timeoutMs Timeout en milisegundos
   * @returns Respuesta con status y texto
   */
  postJson(
    url: string, 
    body: string, 
    headers: Record<string, string>, 
    timeoutMs: number
  ): Promise<{ status: number; text: string }>;
}

/**
 * Implementación de HttpClient usando fetch nativo
 */
export class FetchHttpClient implements HttpClient {
  /**
   * Envía POST JSON con AbortController para timeout
   */
  async postJson(
    url: string, 
    body: string, 
    headers: Record<string, string>, 
    timeoutMs: number
  ): Promise<{ status: number; text: string }> {
    // Validaciones
    if (!url?.trim()) {
      throw new ValidationError('url is required for HTTP request');
    }
    if (typeof body !== 'string') {
      throw new ValidationError('body must be a string');
    }
    if (!headers || typeof headers !== 'object') {
      throw new ValidationError('headers must be an object');
    }
    if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) {
      throw new ValidationError('timeoutMs must be a positive integer');
    }

    // Configurar timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url.trim(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers
        },
        body,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      // Leer respuesta (no lanzar en 4xx/5xx)
      const text = await response.text();
      
      return {
        status: response.status,
        text
      };
    } catch (error) {
      clearTimeout(timeoutId);
      
      // Distinguir timeout de otros errores de red
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          throw new Error(`HTTP request timeout after ${timeoutMs}ms`);
        }
        // Error de red genérico (sin incluir URL por seguridad)
        throw new Error(`Network error: ${error.message}`);
      }
      
      throw wrapUnknown(error, 'Unknown HTTP client error');
    }
  }
}