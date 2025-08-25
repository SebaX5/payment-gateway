import { getPrisma, closePrisma } from '../PrismaClient.js';
import { Config } from '../../../config/index.js';
import { createHash } from 'crypto';

/**
 * Seed database with minimal development data
 */
async function seed(): Promise<void> {
  const prisma = getPrisma();
  
  try {
    // Create demo merchant
    const demoApiKey = 'demo-api-key-12345';
    const apiKeyHash = createHash('sha256').update(demoApiKey).digest('hex');
    
    await prisma.merchant.upsert({
      where: { apiKeyHash },
      update: {},
      create: {
        name: 'Demo Merchant',
        apiKeyHash,
        webhookUrl: 'https://demo.example.com/webhook'
      }
    });
    
    console.log('✓ Demo merchant created/updated');
    
    // Create/update chain configurations
    const chainIds = Config.chains.listChains();
    
    for (const chainId of chainIds) {
      const chainConfig = Config.chains.getChainConfig(chainId);
      if (!chainConfig) continue;
      
      await prisma.chainConfig.upsert({
        where: { id: chainId },
        update: {
          rpcUrl: chainConfig.rpcUrl,
          requiredConfirmations: chainConfig.requiredConfirmations,
          nativeSymbol: chainConfig.nativeSymbol,
          allowedTokens: chainConfig.allowedTokens
        },
        create: {
          id: chainId,
          rpcUrl: chainConfig.rpcUrl,
          requiredConfirmations: chainConfig.requiredConfirmations,
          nativeSymbol: chainConfig.nativeSymbol,
          allowedTokens: chainConfig.allowedTokens
        }
      });
    }
    
    console.log(`✓ ${chainIds.length} chain configurations updated`);
    console.log('Seed completed successfully');
    
  } catch (error) {
    console.error('Seed failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  } finally {
    await closePrisma();
  }
}

seed().catch((error) => {
  console.error('Unhandled seed error:', error);
  process.exit(1);
});