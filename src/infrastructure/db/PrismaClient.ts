import { PrismaClient } from '@prisma/client';

/**
 * Global Prisma client instance for hot-reload safety
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Prisma client instance with minimal logging
 */
const prisma = globalForPrisma.prisma ?? new PrismaClient({
  log: ['error'],
  errorFormat: 'minimal'
});

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

/**
 * Get the singleton Prisma client instance
 * @returns Prisma client instance (never null)
 */
export function getPrisma(): PrismaClient {
  return prisma;
}

/**
 * Close the Prisma client connection
 * @returns Promise that resolves when connection is closed
 */
export async function closePrisma(): Promise<void> {
  await prisma.$disconnect();
}