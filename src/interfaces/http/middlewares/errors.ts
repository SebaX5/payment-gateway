import type { FastifyPluginAsync, FastifyError, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import { AppError, errorToHttpStatus } from '../../../shared/errors';

const errorHandlerPlugin: FastifyPluginAsync = async (fastify) => {
  fastify.setErrorHandler(async (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    // Handle validation errors
    if (error.validation) {
      reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: error.validation.map(v => ({
            field: v.instancePath || v.schemaPath,
            message: v.message,
          })),
        },
      });
      return;
    }

    // Handle application errors
    if (error instanceof AppError) {
      const status = errorToHttpStatus(error);
      reply.status(status).send({
        error: {
          code: error.code,
          message: error.message,
          ...(error.details && { details: error.details }),
        },
      });
      return;
    }

    // Handle Fastify built-in errors
    if (error.statusCode) {
      reply.status(error.statusCode).send({
        error: {
          code: error.code || 'HTTP_ERROR',
          message: error.message,
        },
      });
      return;
    }

    // Handle unexpected errors
    const requestId = request.id || 'unknown';
    reply.status(500).send({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        requestId,
      },
    });
  });
};

export default fp(errorHandlerPlugin, {
  name: 'errorHandler',
});

export { errorHandlerPlugin };