import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../../config/env.schema.js';
import { resolveRequestId } from './request-id.js';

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

/** Which process writes the logs (maintainability rules §1). */
export type ServiceName = 'api' | 'worker';

interface LoggerOptions {
  service: ServiceName;
  nodeEnv: Env['NODE_ENV'];
  logLevel: Env['LOG_LEVEL'];
  appVersion: string;
}

type RequestLogLevel = 'error' | 'warn' | 'info';

function selectLogLevel(
  response: ServerResponse,
  error?: Error,
): RequestLogLevel {
  if (error || response.statusCode >= 500) return 'error';
  if (response.statusCode >= 400) return 'warn';
  return 'info';
}

export function buildLoggerParams(options: LoggerOptions): Params {
  return {
    pinoHttp: {
      level: options.logLevel,
      base: {
        service: options.service,
        env: options.nodeEnv,
        version: options.appVersion,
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
        options.nodeEnv === 'development'
          ? { target: 'pino-pretty', options: { singleLine: true } }
          : undefined,
    },
  };
}
