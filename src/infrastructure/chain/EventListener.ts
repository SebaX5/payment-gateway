import { getHttpClient, getWsClient, supportsWs } from './ViemClient.js';
import { erc20Abi } from './abi/erc20.js';
import type { ObservedTransfer, ScanRange, NativeToken } from './types.js';
import { retryAsync } from '../../shared/utils.js';
import { ValidationError } from '../../shared/errors.js';

const MAX_BLOCK_RANGE = 1000n;
const DEFAULT_POLL_INTERVAL = 12000; // 12 seconds

/**
 * Subscribe to new block headers
 * @param chainId Chain ID
 * @param onBlock Callback for new blocks
 * @param onError Error callback
 * @returns Unsubscribe function
 */
export async function subscribeNewHeads(
  chainId: number,
  onBlock: (blockNumber: bigint) => void,
  onError?: (error: unknown) => void
): Promise<() => Promise<void>> {
  if (supportsWs(chainId)) {
    return subscribeWithWebSocket(chainId, onBlock, onError);
  } else {
    return subscribeWithPolling(chainId, onBlock, onError);
  }
}

/**
 * Subscribe using WebSocket
 */
async function subscribeWithWebSocket(
  chainId: number,
  onBlock: (blockNumber: bigint) => void,
  onError?: (error: unknown) => void
): Promise<() => Promise<void>> {
  const wsClient = await getWsClient(chainId);
  if (!wsClient) {
    throw new ValidationError(`WebSocket not available for chain ${chainId}`);
  }

  const unsubscribe = await wsClient.watchBlockNumber({
    onBlockNumber: onBlock,
    onError: onError || (() => {})
  });

  return async () => {
    unsubscribe();
  };
}

/**
 * Subscribe using HTTP polling
 */
async function subscribeWithPolling(
  chainId: number,
  onBlock: (blockNumber: bigint) => void,
  onError?: (error: unknown) => void,
  intervalMs: number = DEFAULT_POLL_INTERVAL
): Promise<() => Promise<void>> {
  const httpClient = await getHttpClient(chainId);
  let lastBlock = 0n;
  let isRunning = true;

  const poll = async () => {
    while (isRunning) {
      try {
        const currentBlock = await httpClient.getBlockNumber();
        if (currentBlock > lastBlock) {
          lastBlock = currentBlock;
          onBlock(currentBlock);
        }
      } catch (error) {
        if (onError) onError(error);
      }
      
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  };

  // Start polling
  poll().catch(onError || (() => {}));

  return async () => {
    isRunning = false;
  };
}

/**
 * Scan ERC-20 transfers to specific address
 * @param chainId Chain ID
 * @param token Token contract address
 * @param to Recipient address
 * @param range Block range to scan
 * @returns Array of observed transfers
 */
export async function scanErc20Transfers(
  chainId: number,
  token: string,
  to: string,
  range: ScanRange
): Promise<ObservedTransfer[]> {
  const httpClient = await getHttpClient(chainId);
  const transfers: ObservedTransfer[] = [];
  
  // Get token decimals (with cache)
  const decimals = await getTokenDecimals(chainId, token);
  
  // Paginate through block ranges
  for (let fromBlock = range.fromBlock; fromBlock <= range.toBlock; fromBlock += MAX_BLOCK_RANGE) {
    const toBlock = fromBlock + MAX_BLOCK_RANGE - 1n > range.toBlock 
      ? range.toBlock 
      : fromBlock + MAX_BLOCK_RANGE - 1n;
    
    const logs = await retryAsync(
      async () => {
        return await httpClient.getLogs({
          address: token as `0x${string}`,
          event: erc20Abi[0], // Transfer event
          args: {
            to: to as `0x${string}`
          },
          fromBlock,
          toBlock
        });
      },
      { maxAttempts: 3, baseDelayMs: 1000 }
    );

    for (const log of logs) {
      if (log.args.value) {
        transfers.push({
          chainId,
          token,
          to,
          amount: log.args.value,
          txHash: log.transactionHash,
          blockNumber: log.blockNumber,
          decimals
        });
      }
    }
  }
  
  return transfers;
}

/**
 * Scan native token transfers to specific address
 * @param chainId Chain ID
 * @param to Recipient address
 * @param range Block range to scan
 * @returns Array of observed transfers
 */
export async function scanNativeTransfers(
  chainId: number,
  to: string,
  range: ScanRange
): Promise<ObservedTransfer[]> {
  const httpClient = await getHttpClient(chainId);
  const transfers: ObservedTransfer[] = [];
  
  // Paginate through block ranges
  for (let blockNum = range.fromBlock; blockNum <= range.toBlock; blockNum++) {
    const block = await retryAsync(
      async () => {
        return await httpClient.getBlock({
          blockNumber: blockNum,
          includeTransactions: true
        });
      },
      { maxAttempts: 3, baseDelayMs: 1000 }
    );

    if (!block.transactions) continue;

    for (const tx of block.transactions) {
      if (typeof tx === 'string') continue; // Skip if only hash
      
      if (tx.to?.toLowerCase() === to.toLowerCase() && tx.value > 0n) {
        transfers.push({
          chainId,
          token: 'NATIVE',
          to,
          amount: tx.value,
          txHash: tx.hash,
          blockNumber: blockNum,
          decimals: 18 // ETH has 18 decimals
        });
      }
    }
  }
  
  return transfers;
}

// Token decimals cache
const decimalsCache = new Map<string, number>();

/**
 * Get token decimals with caching
 */
async function getTokenDecimals(chainId: number, token: string): Promise<number> {
  const cacheKey = `${chainId}:${token}`;
  const cached = decimalsCache.get(cacheKey);
  if (cached !== undefined) return cached;
  
  const httpClient = await getHttpClient(chainId);
  
  const decimals = await retryAsync(
    async () => {
      return await httpClient.readContract({
        address: token as `0x${string}`,
        abi: erc20Abi,
        functionName: 'decimals'
      }) as number;
    },
    { maxAttempts: 3, baseDelayMs: 1000 }
  );
  
  decimalsCache.set(cacheKey, decimals);
  return decimals;
}