import Redis from 'ioredis'
import { Queue, Worker } from 'bullmq'
import { config } from './environment'
import { logger } from '@/utils/logger'

// Conexión Redis
export const redisConnection = new Redis(config.REDIS_URL, {
  maxRetriesPerRequest: 3,
  retryDelayOnFailover: 100,
  lazyConnect: true,
})

// Colas
export const paymentQueue = new Queue('payment-processing', {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
})

export const blockchainQueue = new Queue('blockchain-monitoring', {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: 50,
    removeOnFail: 25,
    attempts: 5,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
  },
})

// Workers
export const paymentWorker = new Worker(
  'payment-processing',
  async (job) => {
    logger.info(`Processing payment job: ${job.id}`, job.data)
    // Lógica de procesamiento de pagos
  },
  { connection: redisConnection }
)

export const blockchainWorker = new Worker(
  'blockchain-monitoring',
  async (job) => {
    logger.info(`Processing blockchain job: ${job.id}`, job.data)
    // Lógica de monitoreo de blockchain
  },
  { connection: redisConnection }
)