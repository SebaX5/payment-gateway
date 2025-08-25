import { FastifyPluginAsync } from 'fastify'

/**
 * Plugin de rutas de wallets
 * TODO: Implementar casos de uso y lógica de wallets
 */
export const walletRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /wallets - Listar wallets del merchant
  fastify.get('/', async (request, reply) => {
    return {
      message: 'Wallet routes - Coming soon',
      wallets: []
    }
  })

  // POST /wallets - Crear nueva wallet
  fastify.post('/', async (request, reply) => {
    reply.status(501).send({
      error: 'Not implemented',
      message: 'Wallet creation not yet implemented'
    })
  })

  // GET /wallets/:id - Obtener wallet específica
  fastify.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    
    reply.status(501).send({
      error: 'Not implemented',
      message: `Wallet ${id} retrieval not yet implemented`
    })
  })

  // PUT /wallets/:id - Actualizar wallet
  fastify.put('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    
    reply.status(501).send({
      error: 'Not implemented',
      message: `Wallet ${id} update not yet implemented`
    })
  })

  // DELETE /wallets/:id - Eliminar wallet
  fastify.delete('/:id', async (request, reply) => {
    const { id } = request.params as { id: string }
    
    reply.status(501).send({
      error: 'Not implemented',
      message: `Wallet ${id} deletion not yet implemented`
    })
  })
}