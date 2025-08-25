import { FastifyInstance } from 'fastify'
import { healthRoutes } from './health'
import { paymentRoutes } from './payments'
import { walletRoutes } from './wallets'

export async function registerRoutes(fastify: FastifyInstance) {
  // Health check
  await fastify.register(healthRoutes, { prefix: '/health' })
  
  // API routes
  await fastify.register(async function (fastify) {
    await fastify.register(paymentRoutes, { prefix: '/payments' })
    await fastify.register(walletRoutes, { prefix: '/wallets' })
  }, { prefix: '/api/v1' })
}