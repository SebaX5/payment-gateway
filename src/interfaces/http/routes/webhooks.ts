import type { FastifyPluginAsync } from 'fastify';
import type { WebhookDispatcher } from '../../domain/payment/ports/WebhookDispatcher';
import { verifyWebhookSignature } from '../../infrastructure/webhooks/Signer';

interface WebhooksRoutesDeps {
  webhookDispatcher: WebhookDispatcher;
}

const webhooksRoutes: FastifyPluginAsync<WebhooksRoutesDeps> = async (fastify, deps) => {
  // POST /webhooks/incoming - Optional endpoint for testing webhook reception
  fastify.post('/webhooks/incoming', {
    schema: {
      body: {
        type: 'object',
        additionalProperties: true,
      },
      response: {
        204: {
          type: 'null',
        },
      },
    },
  }, async (request, reply) => {
    const signature = request.headers['x-pay-signature'] as string;
    const body = JSON.stringify(request.body);

    if (signature) {
      try {
        // For testing purposes, we'll use a dummy secret
        // In production, this should come from configuration
        const testSecret = 'test-webhook-secret';
        const isValid = verifyWebhookSignature(body, signature, testSecret);
        
        if (!isValid) {
          reply.status(401).send({
            error: {
              code: 'INVALID_SIGNATURE',
              message: 'Webhook signature verification failed',
            },
          });
          return;
        }
      } catch (error) {
        reply.status(400).send({
          error: {
            code: 'SIGNATURE_VERIFICATION_ERROR',
            message: 'Failed to verify webhook signature',
          },
        });
        return;
      }
    }

    // Echo the webhook - just respond with 204 No Content
    reply.status(204).send();
  });
};

export { webhooksRoutes };