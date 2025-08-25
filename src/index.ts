import Fastify from 'fastify'
import { config } from '@/config/environment'
import { registerPlugins } from '@/config/plugins'
import { registerRoutes } from '@/routes'
import { prisma } from '@/config/database'
import { redisConnection } from '@/config/redis'
import { logger } from '@/utils/logger'

const fastify = Fastify({
  logger: {
    level: config.LOG_LEVEL,
    transport: config.NODE_ENV === 'development' ? {
      target: 'pino-pretty',
      options: {
        colorize: true
      }
    } : undefined
  }
})

async function start() {
  try {
    // Registrar plugins
    await registerPlugins(fastify)
    
    // Registrar rutas
    await registerRoutes(fastify)
    
    // Verificar conexiones
    await prisma.$connect()
    logger.info('✅ Database connected')
    
    await redisConnection.ping()
    logger.info('✅ Redis connected')
    
    // Iniciar servidor
    await fastify.listen({ 
      port: config.PORT, 
      host: config.HOST 
    })
    
    logger.info(`🚀 Server running on http://${config.HOST}:${config.PORT}`)
  } catch (error) {
    logger.error('❌ Error starting server:', error)
    process.exit(1)
  }
}

// Manejo de cierre graceful
process.on('SIGINT', async () => {
  logger.info('🛑 Shutting down server...')
  await fastify.close()
  await prisma.$disconnect()
  await redisConnection.quit()
  process.exit(0)
})

start()