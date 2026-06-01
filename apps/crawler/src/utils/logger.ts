/** Structured pino logger for the crawler. */
import pino from 'pino';
import { env } from '../config/env.js';

// Default to plain JSON logs (no extra dependency needed). Set LOG_PRETTY=true
// locally for human-readable output (requires pino-pretty to be installed).
export const logger = pino({
  level: env.logLevel,
  ...(process.env.LOG_PRETTY === 'true'
    ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }
    : {}),
});
