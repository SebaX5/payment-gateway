import { createHash } from 'crypto';
import { ValidationError } from '../../shared/errors.js';

/**
 * Address derivation strategies
 */
type DerivationStrategy = 'HD_XPUB' | 'POOL';

/**
 * Address derivation result
 */
interface AddressDerivation {
  address: string;
  strategy: DerivationStrategy;
  derivationPath?: string;
}

/**
 * Deterministic deposit address manager
 */
export class AddressManager {
  private hdXpub?: string;
  private readonly merchantPools = new Map<string, readonly string[]>();
  private readonly poolCounters = new Map<string, number>();

  /**
   * Configure HD wallet extended public key
   * @param xpub Extended public key (xpub format)
   */
  configureHdXpub(xpub: string): void {
    if (!xpub.startsWith('xpub')) {
      throw new ValidationError('Invalid xpub format: must start with "xpub"');
    }
    this.hdXpub = xpub;
  }

  /**
   * Set address pool for merchant
   * @param merchantId Merchant ID
   * @param addresses Array of pre-generated addresses
   */
  setPool(merchantId: string, addresses: readonly string[]): void {
    if (addresses.length === 0) {
      throw new ValidationError(`Empty address pool for merchant ${merchantId}`);
    }

    // Validate all addresses
    for (const address of addresses) {
      if (!this.isValidAddress(address)) {
        throw new ValidationError(`Invalid address in pool: ${address}`);
      }
    }

    this.merchantPools.set(merchantId, addresses);
    this.poolCounters.set(merchantId, 0);
  }

  /**
   * Derive deposit address for payment
   * @param paymentId Payment ID
   * @param merchantId Merchant ID
   * @returns Address derivation result
   */
  deriveFor(paymentId: string, merchantId: string): AddressDerivation {
    // Try HD derivation first if configured
    if (this.hdXpub) {
      return this.deriveFromHd(paymentId);
    }

    // Fall back to pool strategy
    const pool = this.merchantPools.get(merchantId);
    if (!pool) {
      throw new ValidationError(
        `No address derivation strategy configured for merchant ${merchantId}. ` +
        'Configure HD xpub or set address pool.'
      );
    }

    return this.deriveFromPool(paymentId, merchantId, pool);
  }

  /**
   * Derive address using HD wallet
   */
  private deriveFromHd(paymentId: string): AddressDerivation {
    // Create deterministic index from payment ID
    const hash = createHash('sha256').update(paymentId).digest();
    const index = hash.readUInt32BE(0) % 0x80000000; // Keep within hardened range
    
    const derivationPath = `m/44'/60'/0'/0/${index}`;
    
    // For demo purposes, generate a mock address
    // In production, use proper HD derivation library
    const addressHash = createHash('sha256')
      .update(this.hdXpub!)
      .update(paymentId)
      .digest();
    
    const address = '0x' + addressHash.subarray(0, 20).toString('hex');
    
    return {
      address: this.toChecksumAddress(address),
      strategy: 'HD_XPUB',
      derivationPath
    };
  }

  /**
   * Derive address from pool
   */
  private deriveFromPool(
    paymentId: string, 
    merchantId: string, 
    pool: readonly string[]
  ): AddressDerivation {
    // Use hash of payment ID to select address deterministically
    const hash = createHash('sha256').update(paymentId).digest();
    const index = hash.readUInt32BE(0) % pool.length;
    
    return {
      address: pool[index],
      strategy: 'POOL'
    };
  }

  /**
   * Validate Ethereum address format
   */
  private isValidAddress(address: string): boolean {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
  }

  /**
   * Convert address to checksum format
   */
  private toChecksumAddress(address: string): string {
    const addr = address.toLowerCase().replace('0x', '');
    const hash = createHash('sha256').update(addr).digest('hex');
    
    let checksum = '0x';
    for (let i = 0; i < addr.length; i++) {
      if (parseInt(hash[i], 16) >= 8) {
        checksum += addr[i].toUpperCase();
      } else {
        checksum += addr[i];
      }
    }
    
    return checksum;
  }
}