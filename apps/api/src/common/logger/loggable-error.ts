// Prisma puts the full query arguments (including user input such as
// passwords) into these errors' messages, so their messages are never logged.
const PRISMA_ERROR_NAMES = new Set([
  'PrismaClientValidationError',
  'PrismaClientKnownRequestError',
  'PrismaClientUnknownRequestError',
  'PrismaClientInitializationError',
  'PrismaClientRustPanicError',
]);

interface LoggableError {
  type: string;
  message: string;
  code?: string;
  stack: string;
}

/**
 * The error as it may be written to logs. Prisma errors keep only their type,
 * the failed operation (first line), the reason (last line), their code and
 * stack frames; the argument dump in between is dropped.
 */
export function toLoggableError(error: unknown): unknown {
  if (!(error instanceof Error) || !PRISMA_ERROR_NAMES.has(error.name)) {
    return error;
  }
  const lines = error.message
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const summary = [...new Set([lines[0], lines[lines.length - 1]])]
    .filter((line): line is string => line !== undefined)
    .join(' ');
  const frames = (error.stack ?? '')
    .split('\n')
    .filter((line) => line.trimStart().startsWith('at '));
  const loggable: LoggableError = {
    type: error.name,
    message: summary,
    stack: [`${error.name}: ${summary}`, ...frames].join('\n'),
  };
  const { code } = error as { code?: unknown };
  if (typeof code === 'string') {
    loggable.code = code;
  }
  return loggable;
}
