import { loadAndValidateEnv, type ChainConfig, type ChainsMap } from './env'

// Cargar y validar configuración una sola vez al importar el módulo
const envConfig = loadAndValidateEnv()

/**
 * Interfaz principal de configuración del sistema.
 * Proporciona acceso tipado y seguro a toda la configuración validada.
 */
export interface Config {
  /** Indica si el entorno es producción */
  readonly isProd: boolean
  /** Indica si el entorno es desarrollo */
  readonly isDev: boolean
  /** Indica si el entorno es test */
  readonly isTest: boolean
  /** Puerto del servidor */
  readonly port: number
  /** URL de conexión a la base de datos */
  readonly databaseUrl: string
  /** URL de conexión a Redis */
  readonly redisUrl: string
  /** Secret para validar webhooks */
  readonly webhookSecret: string
  /** Nivel de logging */
  readonly logLevel: string
  /** Mapa de configuraciones por chain ID */
  readonly chains: ChainsMap
  
  /**
   * Obtiene la configuración de un chain específico.
   * @param chainId - ID del chain a buscar
   * @returns Configuración del chain
   * @throws Error si el chain no está configurado
   */
  getChainConfig(chainId: number): ChainConfig
  
  /**
   * Lista todas las configuraciones de chains ordenadas por ID.
   * @returns Array de configuraciones de chains
   */
  listChains(): readonly ChainConfig[]
  
  /**
   * Verifica si un token está permitido en un chain específico.
   * Normaliza addresses a lowercase y compara símbolos case-insensitive.
   * @param chainId - ID del chain
   * @param token - Símbolo del token o address del contrato
   * @returns true si el token está permitido
   */
  hasToken(chainId: number, token: string): boolean
}

/**
 * Normaliza un token (address o símbolo) para comparación.
 * - Addresses (0x...): convierte a lowercase
 * - Símbolos: convierte a uppercase
 */
function normalizeToken(token: string): string {
  const trimmed = token.trim()
  if (trimmed.startsWith('0x')) {
    return trimmed.toLowerCase()
  }
  return trimmed.toUpperCase()
}

/**
 * Implementación del singleton de configuración.
 */
class ConfigImpl implements Config {
  readonly isProd = envConfig.nodeEnv === 'production'
  readonly isDev = envConfig.nodeEnv === 'development'
  readonly isTest = envConfig.nodeEnv === 'test'
  readonly port = envConfig.port
  readonly databaseUrl = envConfig.databaseUrl
  readonly redisUrl = envConfig.redisUrl
  readonly webhookSecret = envConfig.webhookSecret
  readonly logLevel = envConfig.logLevel
  readonly chains = envConfig.chains
  
  getChainConfig(chainId: number): ChainConfig {
    const config = this.chains.get(chainId)
    if (!config) {
      const availableChains = Array.from(this.chains.keys()).join(', ')
      throw new Error(
        `Chain ${chainId} is not configured. Available chains: ${availableChains}`
      )
    }
    return config
  }
  
  listChains(): readonly ChainConfig[] {
    return envConfig.chainsList
  }
  
  hasToken(chainId: number, token: string): boolean {
    const chainConfig = this.getChainConfig(chainId)
    const normalizedToken = normalizeToken(token)
    
    return chainConfig.allowedTokens.some(allowedToken => 
      normalizeToken(allowedToken) === normalizedToken
    )
  }
}

// Singleton de configuración
const configInstance = Object.freeze(new ConfigImpl())

/**
 * Configuración principal del sistema.
 * Singleton inmutable que proporciona acceso a toda la configuración validada.
 */
export default configInstance

// Exportaciones nombradas para conveniencia
export const config = configInstance
export const { nodeEnv, port, databaseUrl, redisUrl, webhookSecret, logLevel } = envConfig
export const { isProd, isDev, isTest } = configInstance

// Re-exportar tipos útiles
export type { ChainConfig, ChainsMap } from './env'