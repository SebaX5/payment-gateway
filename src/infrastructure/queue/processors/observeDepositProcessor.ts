import type { Job, Processor } from 'bullmq';
import type { ObserveDeposit } from '../../../application/payment/index.js';
import { ValidationError, isRetryableError } from '../../../shared/errors.js';
import { isOk } from '../../../shared/types.js';
import { addConfirm, getQueues } from '../bullmq.js';
import type { ObserveDepositJob } from '../types.js';

/**
 * Dependencias del processor de observación de depósitos
 */
export interface ObserveDepositProcessorDeps {
  readonly useCase: ObserveDeposit;
  readonly queues: ReturnType<typeof getQueues>;
}

/**
 * Construye el processor para observar depósitos
 * @param deps Dependencias del processor
 * @returns Processor compatible con BullMQ
 */
export function buildObserveDepositProcessor(
  deps: ObserveDepositProcessorDeps
): Processor<ObserveDepositJob> {
  const { useCase, queues } = deps;

  if (!useCase) {
    throw new ValidationError('useCase is required for observe deposit processor');
  }
  if (!queues) {
    throw new ValidationError('queues is required for observe deposit processor');
  }

  return async (job: Job<ObserveDepositJob>) => {
    const { paymentId } = job.data;

    // Validar entrada
    if (!paymentId?.trim()) {
      throw new ValidationError(`Invalid paymentId in observe job ${job.id}: paymentId is required`);
    }

    try {
      // Ejecutar caso de uso
      const result = await useCase.exec({ paymentId: paymentId.trim() });

      if (isOk(result)) {
        const { txHash } = result.value;
        
        // Si se encontró un depósito, encolar confirmación
        if (txHash) {
          await addConfirm(paymentId.trim(), txHash);
        }
        
        return { success: true, txHash };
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
          paymentId 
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
        paymentId
      };
    }
  };
}