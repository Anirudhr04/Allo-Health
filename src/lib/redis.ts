import { Redis } from '@upstash/redis';

// Initialize the Upstash Redis client
export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

/**
 * Attempts to acquire a distributed lock for a specific key.
 * * @param key The unique identifier for the lock (e.g., `lock:inventory:${productId}`)
 * @param ttlSeconds How long the lock should live before auto-expiring (prevents deadlocks)
 * @returns boolean - True if the lock was acquired, False if it's already locked
 */
export async function acquireLock(key: string, ttlSeconds: number = 5): Promise<boolean> {
  // SETNX pattern: Only set the key if it does not already exist
  // ex: Adds an expiration time in seconds
  const result = await redis.set(key, 'LOCKED', {
    nx: true,
    ex: ttlSeconds,
  });

  // If result is 'OK', we got the lock. If null, someone else has it.
  return result === 'OK';
}

/**
 * Releases a previously acquired lock.
 * * @param key The unique identifier for the lock
 */
export async function releaseLock(key: string): Promise<void> {
  await redis.del(key);
}