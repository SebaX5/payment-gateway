// Tipos y constantes
export {
  QUEUE_OBSERVE,
  QUEUE_CONFIRM,
  QUEUE_WEBHOOK,
  observeJobId,
  confirmJobId,
  webhookJobId,
  type ObserveDepositJob,
  type ConfirmPaymentJob,
  type WebhookJob,
  type JobData
} from './types.js';

// Factoría de colas BullMQ
export {
  getQueues,
  closeQueues,
  addObserve,
  addConfirm,
  addWebhook
} from './bullmq.js';

// Adaptador del puerto JobQueue
export { BullMqJobQueue } from './BullMqJobQueue.js';

// Processors
export {
  buildObserveDepositProcessor,
  type ObserveDepositProcessorDeps
} from './processors/observeDepositProcessor.js';

export {
  buildConfirmPaymentProcessor,
  type ConfirmPaymentProcessorDeps
} from './processors/confirmPaymentProcessor.js';

export {
  buildWebhookDispatchProcessor,
  type WebhookDispatchProcessorDeps
} from './processors/webhookDispatchProcessor.js';