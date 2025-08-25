// Viem client factory
export { getHttpClient, getWsClient, supportsWs, teardownClients } from './ViemClient.js';

// Chain client implementation
export { ViemChainClient } from './ViemChainClient.js';

// Event listening utilities
export { subscribeNewHeads, scanErc20Transfers, scanNativeTransfers } from './EventListener.js';

// Address management
export { AddressManager } from './AddressManager.js';

// Types
export type { ObservedTransfer, ScanRange, NativeToken } from './types.js';
export { NativeToken } from './types.js';

// ERC-20 ABI
export { erc20Abi } from './abi/erc20.js';