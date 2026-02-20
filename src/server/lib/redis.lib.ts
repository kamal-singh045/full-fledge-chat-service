import Redis from 'ioredis';
import { appEnv } from '../env';

export const redisClient = new Redis(appEnv.REDIS_URL, {
  maxRetriesPerRequest: 2
});
