import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';

export interface IdempotencyStore {
  get(key: string): Promise<string | null>;
  set(key: string, responseJson: string, ttlSec: number): Promise<void>;
}

interface IdempotencyPluginOptions {
  store: IdempotencyStore;
}

interface StoredResponse {
  status: number;
  body: unknown;
}

const idempotencyPlugin: FastifyPluginAsync<IdempotencyPluginOptions> = async (fastify, options) => {
  fastify.addHook('preHandler', async (request: FastifyRequest, reply: FastifyReply) => {
    // Only apply to POST requests
    if (request.method !== 'POST') {
      return;
    }

    // Skip for non-payment routes
    if (!request.url.startsWith('/payments')) {
      return;
    }

    const idempotencyKey = request.headers['idempotency-key'] as string;
    
    if (!idempotencyKey) {
      reply.status(400).send({
        error: {
          code: 'MISSING_IDEMPOTENCY_KEY',
          message: 'Idempotency-Key header is required for POST requests',
        },
      });
      return;
    }

    if (idempotencyKey.length > 255) {
      reply.status(400).send({
        error: {
          code: 'INVALID_IDEMPOTENCY_KEY',
          message: 'Idempotency-Key must be 255 characters or less',
        },
      });
      return;
    }

    try {
      const stored = await options.store.get(idempotencyKey);
      
      if (stored) {
        const response: StoredResponse = JSON.parse(stored);
        reply.status(response.status).send(response.body);
        return;
      }
    } catch (error) {
      reply.status(400).send({
        error: {
          code: 'IDEMPOTENCY_STORE_ERROR',
          message: 'Failed to check idempotency key',
        },
      });
      return;
    }
  });

  fastify.addHook('onSend', async (request: FastifyRequest, reply: FastifyReply, payload) => {
    // Only apply to POST requests with idempotency key
    if (request.method !== 'POST' || !request.url.startsWith('/payments')) {
      return payload;
    }

    const idempotencyKey = request.headers['idempotency-key'] as string;
    if (!idempotencyKey) {
      return payload;
    }

    // Only store successful responses (2xx)
    if (reply.statusCode >= 200 && reply.statusCode < 300) {
      try {
        const response: StoredResponse = {
          status: reply.statusCode,
          body: JSON.parse(payload as string),
        };
        
        const ttlSec = 24 * 60 * 60; // 24 hours
        await options.store.set(idempotencyKey, JSON.stringify(response), ttlSec);
      } catch (error) {
        // Log error but don't fail the request
        // In production, you might want to log this
      }
    }

    return payload;
  });
};

export default fp(idempotencyPlugin, {
  name: 'idempotency',
});

export { idempotencyPlugin };