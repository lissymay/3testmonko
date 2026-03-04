import type { ConnectionOptions } from 'bullmq';
import { config } from '../config';

export function getRedisConnectionOptions(): ConnectionOptions {
  return {
    host: config.redis.host,
    port: config.redis.port,
    // Helps BullMQ behave consistently (no built-in request retries).
    maxRetriesPerRequest: null,
  };
}

