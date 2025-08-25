import { FastifyInstance } from 'fastify'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'

export async function registerPlugins(fastify: FastifyInstance) {
  // CORS
  await fastify.register(cors, {
    origin: true,
    credentials: true
  })
  
  // Security headers
  await fastify.register(helmet)
  
  // Rate limiting
  await fastify.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute'
  })
}