/**
 * Observed transfer from blockchain scanning
 */
export interface ObservedTransfer {
  chainId: number;
  token: string; // Symbol or address
  to: string;
  amount: bigint; // In minimal units
  txHash: string;
  blockNumber: bigint;
  decimals: number;
}

/**
 * Block range for scanning operations
 */
export interface ScanRange {
  fromBlock: bigint;
  toBlock: bigint;
}

/**
 * Literal type for native token identification
 */
export const NativeToken = 'NATIVE' as const;
export type NativeToken = typeof NativeToken;