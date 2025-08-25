import type { FastifyReply } from 'fastify';
import type { Result } from '../../shared/types'; // Cambiar de '../shared/result' a '../../shared/types'
import type { AppError } from '../../shared/errors'; // Cambiar de '../shared/errors' a '../../shared/errors'
import { mapErrorToHttpStatus } from '../../shared/errors'; // Cambiar 'errorToHttpStatus' por 'mapErrorToHttpStatus' y corregir ruta
import type { Clock } from '../shared/clock';
import type { UuidGenerator } from '../shared/uuid';
import type { CreatePaymentIntent } from '../application/payment/CreatePaymentIntent';
import type { GetPayment } from '../application/payment/GetPayment';
import type { ObserveDeposit } from '../application/payment/ObserveDeposit';
import type { ConfirmPayment } from '../application/payment/ConfirmPayment';
import type { ExpirePayments } from '../application/payment/ExpirePayments';
import type { DispatchWebhooks } from '../application/payment/DispatchWebhooks';

export interface MerchantContext {
  merchantId: string;
}

export interface HandlerDeps {
  config: {
    bodyLimit?: number;
    corsOrigins?: string[];
  };
  clock: Clock;
  uuid: UuidGenerator;
  useCases: {
    createIntent: CreatePaymentIntent;
    getPayment: GetPayment;
    observeDeposit: ObserveDeposit;
    confirmPayment: ConfirmPayment;
    expirePayments: ExpirePayments;
    dispatchWebhooks: DispatchWebhooks;
  };
}

export function wrapResult<T>(reply: FastifyReply, result: Result<T, AppError>): void {
  if (result.isSuccess()) {
    reply.status(200).send(result.value);
  } else {
    const status = mapErrorToHttpStatus(result.error); // Cambiar 'errorToHttpStatus' por 'mapErrorToHttpStatus'
    reply.status(status).send({
      error: {
        code: result.error.code,
        message: result.error.message,
        ...(result.error.details && { details: result.error.details }),
      },
    });
  }
}