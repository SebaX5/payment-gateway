// Server
export { buildHttpServer } from './server';
export type { HttpServerDeps } from './server';

// Context
export type { MerchantContext, HandlerDeps } from './context';
export { wrapResult } from './context';

// Schemas
export {
  CreatePaymentBodySchema,
  CreatePaymentHeadersSchema,
  GetPaymentParamsSchema,
  PaymentViewSchema,
  CreatePaymentResponseSchema,
  toJsonSchema,
} from './schemas';
export type {
  CreatePaymentBody,
  CreatePaymentHeaders,
  GetPaymentParams,
  PaymentView,
  CreatePaymentResponse,
} from './schemas';

// Middlewares
export { authPlugin } from './middlewares/auth';
export { idempotencyPlugin } from './middlewares/idempotency';
export type { IdempotencyStore } from './middlewares/idempotency';
export { errorHandlerPlugin } from './middlewares/errors';

// Routes
export { paymentsRoutes } from './routes/payments';
export { webhooksRoutes } from './routes/webhooks';