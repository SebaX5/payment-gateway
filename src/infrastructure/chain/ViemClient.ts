import { createPublicClient, createWebSocketPublicClient, http, webSocket } from 'viem';
import type { PublicClient, WebSocketPublicClient } from 'viem';
import { Config } from '../../config/index.js';
import { ValidationError } from '../../shared/errors.js';

/**
 * Cached viem clients by chain ID
 */
interface ClientCache {
  http: PublicClient;
  ws?: WebSocketPublicClient;
}

/**
 * Factory and cache for viem clients (HTTP and WebSocket) by chainId
 */
class ViemClientManager {
  private readonly clients = new Map<number, ClientCache>();
  private readonly initPromises = new Map<number, Promise<ClientCache>>();

  /**
   * Get HTTP client for specified chain
   * @param chainId Chain ID
   * @returns HTTP public client
   * @throws ValidationError if chain not configured
   */
  async getHttpClient(chainId: number): Promise<PublicClient> {
    const cache = await this.getOrCreateClients(chainId);
    return cache.http;
  }

  /**
   * Get WebSocket client for specified chain
   * @param chainId Chain ID
   * @returns WebSocket client or null if not available
   * @throws ValidationError if chain not configured
   */
  async getWsClient(chainId: number): Promise<WebSocketPublicClient | null> {
    const cache = await this.getOrCreateClients(chainId);
    return cache.ws || null;
  }

  /**
   * Check if chain supports WebSocket connections
   * @param chainId Chain ID
   * @returns True if WebSocket is supported
   */
  supportsWs(chainId: number): boolean {
    const chainConfig = Config.chains.getChainConfig(chainId);
    if (!chainConfig) return false;
    
    return chainConfig.rpcUrl.startsWith('wss://') || 
           chainConfig.rpcUrl.includes('ws') ||
           chainConfig.rpcUrl.includes('websocket');
  }

  /**
   * Close all WebSocket connections
   */
  async teardownClients(): Promise<void> {
    const closePromises: Promise<void>[] = [];
    
    for (const cache of this.clients.values()) {
      if (cache.ws) {
        closePromises.push(
          cache.ws.transport.close?.() || Promise.resolve()
        );
      }
    }
    
    await Promise.allSettled(closePromises);
    this.clients.clear();
    this.initPromises.clear();
  }

  /**
   * Get or create clients for chain (thread-safe)
   */
  private async getOrCreateClients(chainId: number): Promise<ClientCache> {
    // Return cached clients if available
    const existing = this.clients.get(chainId);
    if (existing) return existing;

    // Return ongoing initialization if in progress
    const ongoing = this.initPromises.get(chainId);
    if (ongoing) return ongoing;

    // Start new initialization
    const initPromise = this.createClients(chainId);
    this.initPromises.set(chainId, initPromise);

    try {
      const cache = await initPromise;
      this.clients.set(chainId, cache);
      return cache;
    } finally {
      this.initPromises.delete(chainId);
    }
  }

  /**
   * Create new clients for chain
   */
  private async createClients(chainId: number): Promise<ClientCache> {
    const chainConfig = Config.chains.getChainConfig(chainId);
    if (!chainConfig) {
      throw new ValidationError(`Chain ${chainId} not configured`);
    }

    const cache: ClientCache = {
      http: createPublicClient({
        transport: http(chainConfig.rpcUrl, {
          timeout: 30_000,
          retryCount: 3,
          retryDelay: 1000
        })
      })
    };

    // Create WebSocket client if URL suggests WebSocket support
    if (this.supportsWs(chainId)) {
      try {
        const wsUrl = this.getWebSocketUrl(chainConfig.rpcUrl);
        cache.ws = createWebSocketPublicClient({
          transport: webSocket(wsUrl, {
            timeout: 30_000,
            retryCount: 3,
            retryDelay: 1000
          })
        });
      } catch {
        // WebSocket creation failed, continue with HTTP only
      }
    }

    return cache;
  }

  /**
   * Convert HTTP URL to WebSocket URL if possible
   */
  private getWebSocketUrl(rpcUrl: string): string {
    if (rpcUrl.startsWith('wss://')) return rpcUrl;
    if (rpcUrl.startsWith('ws://')) return rpcUrl;
    
    // Try to convert HTTP to WebSocket
    if (rpcUrl.startsWith('https://')) {
      return rpcUrl.replace('https://', 'wss://');
    }
    if (rpcUrl.startsWith('http://')) {
      return rpcUrl.replace('http://', 'ws://');
    }
    
    return rpcUrl;
  }
}

// Singleton instance
const clientManager = new ViemClientManager();

/**
 * Get HTTP client for specified chain
 * @param chainId Chain ID
 * @returns HTTP public client
 */
export function getHttpClient(chainId: number): Promise<PublicClient> {
  return clientManager.getHttpClient(chainId);
}

/**
 * Get WebSocket client for specified chain
 * @param chainId Chain ID
 * @returns WebSocket client or null if not available
 */
export function getWsClient(chainId: number): Promise<WebSocketPublicClient | null> {
  return clientManager.getWsClient(chainId);
}

/**
 * Check if chain supports WebSocket connections
 * @param chainId Chain ID
 * @returns True if WebSocket is supported
 */
export function supportsWs(chainId: number): boolean {
  return clientManager.supportsWs(chainId);
}

/**
 * Close all WebSocket connections
 */
export function teardownClients(): Promise<void> {
  return clientManager.teardownClients();
}