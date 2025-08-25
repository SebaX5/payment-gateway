import type { PrismaClient } from '@prisma/client';
import { getPrisma } from './PrismaClient.js';

/**
 * Outbox event for infrastructure layer
 */
export interface OutboxEvent {
  id: string;
  type: string;
  payload: any;
  attempts: number;
  nextRunAt: Date;
  createdAt: Date;
}

/**
 * Pull due outbox events for processing
 * @param limit Maximum number of events to retrieve
 * @param now Current timestamp
 * @returns Array of due outbox events
 */
export async function pullDueEvents(limit: number, now: Date): Promise<OutboxEvent[]> {
  const prisma = getPrisma();
  
  const events = await prisma.outboxEvent.findMany({
    where: {
      processedAt: null,
      nextRunAt: { lte: now }
    },
    orderBy: { nextRunAt: 'asc' },
    take: limit
  });

  return events.map(event => ({
    id: event.id,
    type: event.type,
    payload: event.payload,
    attempts: event.attempts,
    nextRunAt: event.nextRunAt,
    createdAt: event.createdAt
  }));
}

/**
 * Mark outbox event as processed
 * @param id Event ID
 * @param when Timestamp when processed
 */
export async function markProcessed(id: string, when: Date): Promise<void> {
  const prisma = getPrisma();
  
  await prisma.outboxEvent.update({
    where: { id },
    data: { processedAt: when }
  });
}

/**
 * Schedule retry for failed outbox event with exponential backoff
 * @param id Event ID
 * @param attempts Current attempt count
 * @param baseMs Base delay in milliseconds
 */
export async function scheduleRetry(id: string, attempts: number, baseMs: number): Promise<void> {
  const prisma = getPrisma();
  
  // Exponential backoff with jitter: baseMs * (2^attempts) + random(0, 1000)
  const backoffMs = baseMs * Math.pow(2, attempts) + Math.random() * 1000;
  const nextRunAt = new Date(Date.now() + backoffMs);
  
  await prisma.outboxEvent.update({
    where: { id },
    data: {
      attempts: attempts + 1,
      nextRunAt
    }
  });
}