import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { MerchantContext } from '../context';

declare module 'fastify' {
  interface FastifyRequest {
    merchant: MerchantContext;
  }
}

interface AuthPluginOptions {
  verifyApiKey: (apiKey: string) => Promise<{ merchantId: string } | null>;
}

const authPlugin: FastifyPluginAsync<AuthPluginOptions> = async (fastify, options) => {
  fastify.addHook('preHandler', async (request: FastifyRequest, reply) => {
    // Skip auth for health checks
    if (request.url === '/health' || request.url === '/ready') {
      return;
    }

    const authorization = request.headers.authorization;
    
    if (!authorization) {
      reply.status(401).header('WWW-Authenticate', 'Bearer').send({
        error: {
          code: 'MISSING_AUTHORIZATION',
          message: 'Authorization header is required. Use: Authorization: Bearer <api-key>',
        },
      });
      return;
    }

    const match = authorization.match(/^Bearer (.+)$/);
    if (!match) {
      reply.status(401).header('WWW-Authenticate', 'Bearer').send({
        error: {
          code: 'INVALID_AUTHORIZATION_FORMAT',
          message: 'Authorization must be in format: Bearer <api-key>',
        },
      });
      return;
    }

    const apiKey = match[1];
    const merchant = await options.verifyApiKey(apiKey);
    
    if (!merchant) {
      reply.status(401).header('WWW-Authenticate', 'Bearer').send({
        error: {
          code: 'INVALID_API_KEY',
          message: 'Invalid API key provided',
        },
      });
      return;
    }

    request.merchant = { merchantId: merchant.merchantId };
  });
};

export default fp(authPlugin, {
  name: 'auth',
});

export { authPlugin };