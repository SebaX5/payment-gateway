import type { FastifyInstance } from 'fastify';
import fastify from 'fastify';
import cors from '@fastify/cors';
import type { Logger } from '../shared/logger';
import type { Clock } from '../shared/clock';
import type { UuidGenerator } from '../shared/uuid';
import type { PaymentRepository } from '../domain/payment/ports/PaymentRepository';
import type { JobQueue } from '../domain/payment/ports/JobQueue';
import type { ChainClient } from '../domain/payment/ports/ChainClient';
import type { WebhookDispatcher } from '../domain/payment/ports/WebhookDispatcher';
import type { IdempotencyStore } from './middlewares/idempotency';
import { authPlugin } from './middlewares/auth';
import { idempotencyPlugin } from './middlewares/idempotency';
import { errorHandlerPlugin } from './middlewares/errors';
import { paymentsRoutes } from './routes/payments';
import { webhooksRoutes } from './routes/webhooks';
import type { HandlerDeps } from './context';

export interface HttpServerDeps {
  config: {
    bodyLimit?: number;
    corsOrigins?: string[];
  };
  logger: Logger;
  clock: Clock;
  uuid: UuidGenerator;
  paymentRepo: PaymentRepository;
  jobQueue: JobQueue;
  chainClient: ChainClient;
  webhookDispatcher: WebhookDispatcher;
  verifyApiKey: (apiKey: string) => Promise<{ merchantId: string } | null>;
  idempotencyStore: IdempotencyStore;
  useCases: HandlerDeps['useCases'];
}

export async function buildHttpServer(deps: HttpServerDeps): Promise<FastifyInstance> {
  const server = fastify({
    bodyLimit: deps.config.bodyLimit ?? 1024 * 1024, // 1MB default
    disableRequestLogging: true,
  });

  // Register CORS
  await server.register(cors, {
    origin: deps.config.corsOrigins ?? ['*'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  });

  // Register error handler
  await server.register(errorHandlerPlugin);

  // Register auth middleware
  await server.register(authPlugin, { verifyApiKey: deps.verifyApiKey });

  // Register idempotency middleware
  await server.register(idempotencyPlugin, { store: deps.idempotencyStore });

  // Decorate request with merchant context
  server.decorateRequest('merchant', null);

  // Health checks
  server.get('/health', async () => ({ status: 'ok' }));
  server.get('/ready', async () => ({ status: 'ready' }));

  // Register routes
  const handlerDeps: HandlerDeps = {
    config: deps.config,
    clock: deps.clock,
    uuid: deps.uuid,
    useCases: deps.useCases,
  };

  await server.register(paymentsRoutes, handlerDeps);
  await server.register(webhooksRoutes, { webhookDispatcher: deps.webhookDispatcher });

  return server;
}