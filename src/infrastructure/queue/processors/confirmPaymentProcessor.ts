import type { Job, Processor } from 'bullmq';
import type { ConfirmPayment } from '../../../application/payment/index.js';
import { ValidationError, isRetryableError } from '../../../shared/errors.js';
import { isOk } from '../../../shared/types.js';
import { addConfirm, getQueues } from '../bullmq.js';
import { confirmJobId, type ConfirmPaymentJob } from '../types.js';

/**
 * Dependencias del processor de confirmación de pagos
 */
export interface ConfirmPaymentProcessorDeps {
  readonly useCase: ConfirmPayment;
  readonly queues: ReturnType<typeof getQueues>;
}

/**
 * Delay base para reprogramar confirmaciones (en milisegundos)
 */
const BASE_CONFIRMATION_DELAY = 15000; // 15 segundos

/**
 * Construye el processor para confirmar pagos
 * @param deps Dependencias del processor
 * @returns Processor compatible con BullMQ
 */
export function buildConfirmPaymentProcessor(
  deps: ConfirmPaymentProcessorDeps
): Processor<ConfirmPaymentJob> {
  const { useCase, queues } = deps;

  if (!useCase) {
    throw new ValidationError('useCase is required for confirm payment processor');
  }
  if (!queues) {
    throw new ValidationError('queues is required for confirm payment processor');
  }

  return async (job: Job<ConfirmPaymentJob>) => {
    const { paymentId, txHash } = job.data;

    // Validar entrada
    if (!paymentId?.trim()) {
      throw new ValidationError(`Invalid paymentId in confirm job ${job.id}: paymentId is required`);
    }
    if (!txHash?.trim()) {
      throw new ValidationError(`Invalid txHash in confirm job ${job.id}: txHash is required`);
    }

    try {
      // Ejecutar caso de uso
      const result = await useCase.exec({ 
        paymentId: paymentId.trim(), 
        txHash: txHash.trim() 
      });

      if (isOk(result)) {
        const { confirmed, currentConfirmations, requiredConfirmations } = result.value;
        
        if (confirmed) {
          // Pago confirmado, no necesita más procesamiento
          return { 
            success: true, 
            confirmed: true,
            confirmations: currentConfirmations,
            paymentId,
            txHash
          };
        } else {
          // Aún no alcanza las confirmaciones requeridas, reprogramar
          const remainingConfirmations = requiredConfirmations - currentConfirmations;
          const delay = BASE_CONFIRMATION_DELAY * Math.min(remainingConfirmations, 10);
          
          // Reprogramar con el mismo jobId para evitar duplicados
          const jobId = confirmJobId(paymentId.trim(), txHash.trim());
          
          await queues.confirm.add(
            'confirm-payment',
            { paymentId: paymentId.trim(), txHash: txHash.trim() },
            { 
              jobId,
              delay,
              attempts: 10 // Más intentos para confirmaciones
            }
          );
          
          return {
            success: true,
            confirmed: false,
            confirmations: currentConfirmations,
            required: requiredConfirmations,
            rescheduled: true,
            nextCheckDelay: delay,
            paymentId,
            txHash
          };
        }
      } else {
        const error = result.error;
        
        // Si es un error reintetable, dejar que BullMQ reintente
        if (isRetryableError(error)) {
          throw error;
        }
        
        // Si no es reintetable, completar sin reintento
        return { 
          success: false, 
          error: error.message,
          paymentId,
          txHash
        };
      }
    } catch (error) {
      // Determinar si el error es reintetable
      if (error instanceof Error && isRetryableError(error)) {
        throw error; // BullMQ reintentará
      }
      
      // Error no reintetable, completar job
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        paymentId,
        txHash
      };
    }
  };
}