import type { FastifyPluginAsync } from 'fastify';
import { CreatePaymentBodySchema, CreatePaymentHeadersSchema, GetPaymentParamsSchema, PaymentViewSchema } from '../schemas';
import type { HandlerDeps } from '../context';
import { wrapResult } from '../context';

const paymentsRoutes: FastifyPluginAsync<HandlerDeps> = async (fastify, deps) => {
  // POST /payments
  fastify.post('/payments', {
    schema: {
      body: CreatePaymentBodySchema,
      headers: CreatePaymentHeadersSchema,
      response: {
        201: {
          type: 'object',
          properties: {
            payment: PaymentViewSchema,
            expiresAt: { type: 'string' },
          },
        },
      },
    },
  }, async (request, reply) => {
    const { amount, currency, chainId, metadata } = request.body as any;
    const { merchantId } = request.merchant;

    const result = await deps.useCases.createIntent.exec({
      merchantId,
      amount,
      currency,
      chainId,
      metadata,
    });

    if (result.isSuccess()) {
      const payment = result.value;
      reply.status(201).send({
        payment: {
          id: payment.id,
          merchantId: payment.merchantId,
          amount: payment.amount.toString(),
          currency: payment.currency,
          chainId: payment.chainId,
          status: payment.status,
          depositAddress: payment.depositAddress,
          txHash: payment.txHash,
          confirmations: payment.confirmations,
          requiredConfirmations: payment.requiredConfirmations,
          metadata: payment.metadata,
          createdAt: payment.createdAt.toISOString(),
          updatedAt: payment.updatedAt.toISOString(),
          expiresAt: payment.expiresAt.toISOString(),
        },
        expiresAt: payment.expiresAt.toISOString(),
      });
    } else {
      wrapResult(reply, result);
    }
  });

  // GET /payments/:id
  fastify.get('/payments/:id', {
    schema: {
      params: GetPaymentParamsSchema,
      response: {
        200: PaymentViewSchema,
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as any;
    const { merchantId } = request.merchant;

    const result = await deps.useCases.getPayment.exec({ paymentId: id, merchantId });

    if (result.isSuccess()) {
      const payment = result.value;
      reply.status(200).send({
        id: payment.id,
        merchantId: payment.merchantId,
        amount: payment.amount.toString(),
        currency: payment.currency,
        chainId: payment.chainId,
        status: payment.status,
        depositAddress: payment.depositAddress,
        txHash: payment.txHash,
        confirmations: payment.confirmations,
        requiredConfirmations: payment.requiredConfirmations,
        metadata: payment.metadata,
        createdAt: payment.createdAt.toISOString(),
        updatedAt: payment.updatedAt.toISOString(),
        expiresAt: payment.expiresAt.toISOString(),
      });
    } else {
      wrapResult(reply, result);
    }
  });
};

export { paymentsRoutes };