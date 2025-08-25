import { FastifyInstance } from 'fastify'
import { prisma } from '@/config/database'
import { redisConnection } from '@/config/redis'
import { ethereumClient } from '@/config/blockchain'

export async function healthRoutes(fastify: FastifyInstance) {
  fastify.get('/', async (request, reply) => {
    return { status: 'ok', timestamp: new Date().toISOString() }
  })
  
  fastify.get('/detailed', async (request, reply) => {
    const checks = {
      database: false,
      redis: false,
      ethereum: false
    }
    
    try {
      await prisma.$queryRaw`SELECT 1`
      checks.database = true
    } catch (error) {
      fastify.log.error('Database health check failed:', error)
    }
    
    try {
      await redisConnection.ping()
      checks.redis = true
    } catch (error) {
      fastify.log.error('Redis health check failed:', error)
    }
    
    try {
      await ethereumClient.getBlockNumber()
      checks.ethereum = true
    } catch (error) {
      fastify.log.error('Ethereum health check failed:', error)
    }
    
    const allHealthy = Object.values(checks).every(Boolean)
    
    return {
      status: allHealthy ? 'ok' : 'degraded',
      checks,
      timestamp: new Date().toISOString()
    }
  })
}