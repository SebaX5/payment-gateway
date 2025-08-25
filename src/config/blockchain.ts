import { createPublicClient, createWalletClient, http, parseEther } from 'viem'
import { mainnet, polygon } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { config } from './environment'

// Clientes públicos para lectura
export const ethereumClient = createPublicClient({
  chain: mainnet,
  transport: http(config.ETHEREUM_RPC_URL)
})

export const polygonClient = config.POLYGON_RPC_URL ? createPublicClient({
  chain: polygon,
  transport: http(config.POLYGON_RPC_URL)
}) : null

// Cliente wallet para transacciones (si se proporciona private key)
export const walletClient = config.PRIVATE_KEY ? createWalletClient({
  chain: mainnet,
  transport: http(config.ETHEREUM_RPC_URL),
  account: privateKeyToAccount(config.PRIVATE_KEY as `0x${string}`)
}) : null

// Utilidades
export const parseEth = parseEther

export async function getBlockNumber(network: 'ethereum' | 'polygon' = 'ethereum') {
  const client = network === 'ethereum' ? ethereumClient : polygonClient
  if (!client) throw new Error(`${network} client not configured`)
  return await client.getBlockNumber()
}

export async function getBalance(address: `0x${string}`, network: 'ethereum' | 'polygon' = 'ethereum') {
  const client = network === 'ethereum' ? ethereumClient : polygonClient
  if (!client) throw new Error(`${network} client not configured`)
  return await client.getBalance({ address })
}