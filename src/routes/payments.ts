import { FastifyPluginAsync } from 'fastify'
import { paymentsRoutes } from '../interfaces/http/routes/payments'

/**
 * Plugin de rutas de pagos que reutiliza la implementación de la capa HTTP
 */
export const paymentRoutes: FastifyPluginAsync = async (fastify, opts) => {
  // Registrar las rutas de payments desde la capa de interfaces HTTP
  await fastify.register(paymentsRoutes, opts)
}