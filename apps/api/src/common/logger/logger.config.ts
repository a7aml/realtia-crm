import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../../config/env.schema.js';
import { resolveRequestId } from './request-id.js';

const SERVICE_NAME = 'api';
const UNLOGGED_PATHS = new Set(['/health/live']);

/** Never written to logs (security rules §12). */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
];

type LoggerEnv = Pick<Env, 'NODE_ENV' | 'LOG_LEVEL' | 'APP_VERSION'>;

type RequestLogLevel = 'error' | 'warn' | 'info';

function selectLogLevel(
  response: ServerResponse,
  error?: Error,
): RequestLogLevel {
  if (error || response.statusCode >= 500) return 'error';
  if (response.statusCode >= 400) return 'warn';
  return 'info';
}

export function buildLoggerParams(env: LoggerEnv): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      base: {
        service: SERVICE_NAME,
        env: env.NODE_ENV,
        version: env.APP_VERSION,
      },
      redact: { paths: REDACTED_PATHS, censor: '[REDACTED]' },
      genReqId: resolveRequestId,
      customLogLevel: (_request, response, error) =>
        selectLogLevel(response, error),
      autoLogging: {
        ignore: (request: IncomingMessage) =>
          UNLOGGED_PATHS.has(request.url ?? ''),
      },
      transport:
        env.NODE_ENV === 'development'
          ? { target: 'pino-pretty', options: { singleLine: true } }
          : undefined,
    },
  };
}
