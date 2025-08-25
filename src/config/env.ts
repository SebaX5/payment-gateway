import { z } from 'zod'
import dotenv from 'dotenv'

/**
 * Parsea una cadena CSV a un array de strings, eliminando espacios y duplicados
 * manteniendo el orden de aparición.
 */
export function parseCsvToList(input: string): string[] {
  if (!input.trim()) return []
  
  const items = input.split(',').map(item => item.trim()).filter(Boolean)
  return [...new Set(items)] // Elimina duplicados manteniendo orden
}

/**
 * Parsea un string a número entero con validación estricta.
 * @throws Error si el input no es un entero válido
 */
export function parseIntStrict(input: string, field: string): number {
  const trimmed = input.trim()
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`Field '${field}' must be a valid integer, got: '${input}'`)
  }
  
  const parsed = parseInt(trimmed, 10)
  if (isNaN(parsed)) {
    throw new Error(`Field '${field}' failed to parse as integer: '${input}'`)
  }
  
  return parsed
}

/**
 * Convierte un string decimal a BigInt considerando los decimales especificados.
 * Útil para manejar tokens ERC20 con diferentes decimales.
 */
export function parseDecimalStringToBigInt(input: string, decimals: number): bigint {
  const trimmed = input.trim()
  if (!/^\d*\.?\d*$/.test(trimmed)) {
    throw new Error(`Invalid decimal format: '${input}'`)
  }
  
  const [integer = '0', fractional = ''] = trimmed.split('.')
  const paddedFractional = fractional.padEnd(decimals, '0').slice(0, decimals)
  const fullString = integer + paddedFractional
  
  return BigInt(fullString || '0')
}

// Esquema base para validación de variables de entorno
const BaseEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d+$/, 'PORT must be a numeric string').transform(val => {
    const port = parseInt(val, 10)
    if (port <= 0 || port > 65535) {
      throw new Error('PORT must be between 1 and 65535')
    }
    return port
  }),
  DATABASE_URL: z.string().url('DATABASE_URL must be a valid URL'),
  REDIS_URL: z.string().url('REDIS_URL must be a valid URL'),
  WEBHOOK_SECRET: z.string().min(16, 'WEBHOOK_SECRET must be at least 16 characters'),
  CHAIN_IDS: z.string().min(1, 'CHAIN_IDS cannot be empty').transform(val => {
    const chainIds = parseCsvToList(val)
    return chainIds.map(id => parseIntStrict(id, 'CHAIN_IDS'))
  }),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info')
})

// Esquema dinámico que incluye las claves por chain
export const EnvSchema = BaseEnvSchema.and(
  z.record(z.string(), z.string().optional())
).refine((data) => {
  // Validar que existan las claves requeridas para cada chain
  const chainIds = data.CHAIN_IDS as number[]
  const missing: string[] = []
  
  for (const chainId of chainIds) {
    const rpcKey = `RPC_URL_${chainId}`
    const confirmationsKey = `CONFIRMATIONS_${chainId}`
    
    if (!data[rpcKey]) {
      missing.push(rpcKey)
    } else if (!data[rpcKey]!.match(/^https?:\/\//)) {
      throw new Error(`${rpcKey} must be a valid HTTP(S) URL`)
    }
    
    if (!data[confirmationsKey]) {
      missing.push(confirmationsKey)
    } else {
      const confirmations = parseIntStrict(data[confirmationsKey]!, confirmationsKey)
      if (confirmations < 0) {
        throw new Error(`${confirmationsKey} must be >= 0`)
      }
    }
  }
  
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
  }
  
  return true
})

// Tipos derivados
export type RawEnv = z.input<typeof EnvSchema>
export type ValidatedEnv = z.output<typeof EnvSchema>

export interface ChainConfig {
  readonly id: number
  readonly rpcUrl: string
  readonly requiredConfirmations: number
  readonly allowedTokens: readonly string[]
  readonly nativeSymbol: string
}

export type ChainsMap = ReadonlyMap<number, ChainConfig>

/**
 * Obtiene el símbolo nativo por defecto para un chain ID conocido.
 */
function getDefaultNativeSymbol(chainId: number): string {
  const defaults: Record<number, string> = {
    1: 'ETH',      // Ethereum Mainnet
    8453: 'ETH',   // Base
    42161: 'ETH',  // Arbitrum One
    137: 'MATIC',  // Polygon
    10: 'ETH',     // Optimism
    56: 'BNB',     // BSC
    43114: 'AVAX', // Avalanche
    250: 'FTM',    // Fantom
  }
  
  return defaults[chainId] || 'ETH'
}

/**
 * Construye la configuración de chains a partir de las variables de entorno validadas.
 * @throws Error si falta alguna configuración requerida para los chains declarados
 */
export function buildChainConfigFromEnv(env: ValidatedEnv): {
  chainsMap: ChainsMap
  chainsList: readonly ChainConfig[]
} {
  const chainIds = env.CHAIN_IDS as number[]
  const configs: ChainConfig[] = []
  
  for (const chainId of chainIds) {
    const rpcUrl = env[`RPC_URL_${chainId}`]!
    const confirmations = parseIntStrict(env[`CONFIRMATIONS_${chainId}`]!, `CONFIRMATIONS_${chainId}`)
    const allowedTokensRaw = env[`ALLOWED_TOKENS_${chainId}`] || ''
    const nativeSymbol = env[`NATIVE_SYMBOL_${chainId}`] || getDefaultNativeSymbol(chainId)
    
    const allowedTokens = parseCsvToList(allowedTokensRaw)
    
    const config: ChainConfig = Object.freeze({
      id: chainId,
      rpcUrl,
      requiredConfirmations: confirmations,
      allowedTokens: Object.freeze(allowedTokens),
      nativeSymbol
    })
    
    configs.push(config)
  }
  
  // Ordenar por chain ID
  configs.sort((a, b) => a.id - b.id)
  
  const chainsMap = new Map(configs.map(config => [config.id, config]))
  
  return {
    chainsMap: chainsMap as ChainsMap,
    chainsList: Object.freeze(configs)
  }
}

/**
 * Carga y valida las variables de entorno del proceso.
 * Opcionalmente carga el archivo .env si no se ha cargado previamente.
 * @throws Error si la validación falla o faltan variables requeridas
 */
export function loadAndValidateEnv(): {
  readonly raw: ValidatedEnv
  readonly chains: ChainsMap
  readonly chainsList: readonly ChainConfig[]
  readonly nodeEnv: 'development' | 'test' | 'production'
  readonly port: number
  readonly databaseUrl: string
  readonly redisUrl: string
  readonly webhookSecret: string
  readonly logLevel: string
} {
  // Cargar .env solo si no se ha cargado antes
  if (!process.env._DOTENV_LOADED) {
    dotenv.config()
    process.env._DOTENV_LOADED = 'true'
  }
  
  const result = EnvSchema.safeParse(process.env)
  
  if (!result.success) {
    const errors = result.error.errors.map(err => {
      const path = err.path.length > 0 ? err.path.join('.') : 'root'
      return `${path}: ${err.message}`
    })
    
    throw new Error(
      `Environment validation failed:\n${errors.join('\n')}\n\n` +
      'Please check your .env file and ensure all required variables are set.'
    )
  }
  
  const validated = result.data
  const { chainsMap, chainsList } = buildChainConfigFromEnv(validated)
  
  return Object.freeze({
    raw: validated,
    chains: chainsMap,
    chainsList,
    nodeEnv: validated.NODE_ENV,
    port: validated.PORT,
    databaseUrl: validated.DATABASE_URL,
    redisUrl: validated.REDIS_URL,
    webhookSecret: validated.WEBHOOK_SECRET,
    logLevel: validated.LOG_LEVEL
  })
}