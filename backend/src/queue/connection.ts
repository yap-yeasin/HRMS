import IORedis from 'ioredis';
import { env } from '../config/env';

// Shared Redis connection for all BullMQ queues/workers. BullMQ requires
// maxRetriesPerRequest: null on the connection used by workers/queues.
export const redisConnection = new IORedis(env.redisUrl, {
  maxRetriesPerRequest: null,
});
