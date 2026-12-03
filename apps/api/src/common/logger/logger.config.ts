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

/**
 * Query parameters whose values never reach the logs: search text is
 * names, emails and phone numbers (global-search.md §4).
 */
export const PRIVATE_QUERY_PARAMS = ['search', 'q'] as const;
const PRIVATE_VALUE = '[REDACTED]';

interface SerializedRequest {
  url?: string;
  query?: Record<string, unknown>;
  [key: string]: unknown;
}

/** The logged request without the values of private query parameters. */
export function withoutPrivateQuery<T extends SerializedRequest>(req: T): T {
  const query = req.query ? { ...req.query } : req.query;
  for (const name of PRIVATE_QUERY_PARAMS) {
    if (query && query[name] !== undefined) query[name] = PRIVATE_VALUE;
  }
  let url = req.url;
  if (url?.includes('?')) {
    const [path, search] = url.split('?', 2) as [string, string];
    const params = new URLSearchParams(search);
    const hidden = PRIVATE_QUERY_PARAMS.filter((name) => params.has(name));
    for (const name of hidden) params.set(name, PRIVATE_VALUE);
    // Other requests keep their url exactly as it came.
    if (hidden.length > 0) url = `${path}?${params.toString()}`;
  }
  return { ...req, url, query };
}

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
      serializers: {
        req: (req: SerializedRequest) => withoutPrivateQuery(req),
      },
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
