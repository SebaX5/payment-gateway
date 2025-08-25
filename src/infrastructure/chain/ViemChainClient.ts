import { getHttpClient } from './ViemClient.js';
import { scanErc20Transfers } from './EventListener.js';
import type { ChainClient } from '../../domain/payment/PaymentPorts.js';
import { Result, success, failure } from '../../shared/types.js';
import { NotFoundError, ExternalDependencyError, wrapUnknown } from '../../shared/errors.js';
import { retryAsync } from '../../shared/utils.js';

const DEFAULT_SCAN_BLOCKS = 100n;
const OPERATION_TIMEOUT = 30000;

/**
 * Viem implementation of ChainClient domain port
 */
export class ViemChainClient implements ChainClient {
  /**
   * Get current block number for chain
   * @param chainId Chain ID
   * @returns Current block number
   */
  async getCurrentBlock(chainId: number): Promise<number> {
    try {
      const client = await getHttpClient(chainId);
      
      const blockNumber = await retryAsync(
        async () => {
          const result = await Promise.race([
            client.getBlockNumber(),
            new Promise<never>((_, reject) => 
              setTimeout(() => reject(new Error('Timeout')), OPERATION_TIMEOUT)
            )
          ]);
          return result;
        },
        { maxAttempts: 3, baseDelayMs: 1000 }
      );
      
      const blockNum = Number(blockNumber);
      if (blockNum < 0) {
        throw new ExternalDependencyError(`Invalid block number from chain ${chainId}: ${blockNum}`);
      }
      
      return blockNum;
    } catch (error) {
      throw wrapUnknown(error, `Failed to get current block for chain ${chainId}`);
    }
  }

  /**
   * Get transaction receipt
   * @param chainId Chain ID
   * @param txHash Transaction hash
   * @returns Result with receipt or NotFoundError
   */
  async getTxReceipt(
    chainId: number, 
    txHash: string
  ): Promise<Result<{ blockNumber: number }, NotFoundError>> {
    try {
      const client = await getHttpClient(chainId);
      
      const receipt = await retryAsync(
        async () => {
          return await Promise.race([
            client.getTransactionReceipt({ hash: txHash as `0x${string}` }),
            new Promise<never>((_, reject) => 
              setTimeout(() => reject(new Error('Timeout')), OPERATION_TIMEOUT)
            )
          ]);
        },
        { maxAttempts: 3, baseDelayMs: 1000 }
      );
      
      if (!receipt || !receipt.blockNumber) {
        return failure(new NotFoundError(`Transaction receipt not found: ${txHash} on chain ${chainId}`));
      }
      
      return success({
        blockNumber: Number(receipt.blockNumber)
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('not found')) {
        return failure(new NotFoundError(`Transaction not found: ${txHash} on chain ${chainId}`));
      }
      
      throw wrapUnknown(error, `Failed to get transaction receipt: ${txHash} on chain ${chainId}`);
    }
  }

  /**
   * Find ERC-20 transfer to address
   * @param params Search parameters
   * @returns Result with transfer or NotFoundError
   */
  async findErc20TransferTo(params: {
    chainId: number;
    token: string;
    to: string;
    minAmount: bigint;
    scanBlocks?: number;
  }): Promise<Result<{ txHash: string; amount: bigint }, NotFoundError>> {
    try {
      const { chainId, token, to, minAmount, scanBlocks = Number(DEFAULT_SCAN_BLOCKS) } = params;
      
      // Get current block and calculate scan range
      const currentBlock = BigInt(await this.getCurrentBlock(chainId));
      const fromBlock = currentBlock - BigInt(scanBlocks);
      
      // Normalize addresses for comparison
      const normalizedTo = to.toLowerCase();
      const normalizedToken = token.toLowerCase();
      
      // Scan for transfers
      const transfers = await scanErc20Transfers(
        chainId,
        normalizedToken,
        normalizedTo,
        { fromBlock, toBlock: currentBlock }
      );
      
      // Find first transfer >= minAmount
      for (const transfer of transfers) {
        if (transfer.amount >= minAmount) {
          return success({
            txHash: transfer.txHash,
            amount: transfer.amount
          });
        }
      }
      
      return failure(new NotFoundError(
        `No ERC-20 transfer found: token=${token}, to=${to}, minAmount=${minAmount.toString()}, chain=${chainId}`
      ));
    } catch (error) {
      throw wrapUnknown(
        error, 
        `Failed to find ERC-20 transfer: token=${params.token}, to=${params.to}, chain=${params.chainId}`
      );
    }
  }
}