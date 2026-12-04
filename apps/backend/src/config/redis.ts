import { Redis } from 'ioredis';
import { getEnv } from './env.js';
import { logger } from './logger.js';

let redisClient: Redis | null = null;

export function getRedis(): Redis {
  if (redisClient) return redisClient;
  const env = getEnv();
  redisClient = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: null, // Required by BullMQ
    lazyConnect: true,
    retryStrategy: (times) => {
      if (env.NODE_ENV === 'test') return null;
      return Math.min(times * 200, 3000);
    },
  });
  redisClient.on('error', (err) => {
    logger.error('Redis connection error', { error: err.message });
  });
  return redisClient;
}

export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}
