import { HttpStatus } from '@nestjs/common';
import { type ClassConstructor, plainToInstance } from 'class-transformer';
import { type ValidationError, validateSync } from 'class-validator';
import { AppException } from '../../../common/exceptions/app.exception.js';
import { fromLocalDateTime } from '../../../common/time/local-date-time.js';
import { ToolErrorCode } from './tool-registry.js';

const fieldsOf = (errors: ValidationError[], parent = ''): string[] =>
  errors.flatMap((error) => {
    const path = parent ? `${parent}.${error.property}` : error.property;
    return error.children?.length ? fieldsOf(error.children, path) : [path];
  });

/**
 * The owning module's own request DTO, built and validated exactly as the
 * HTTP pipe would, so a tool can never pass what a request could not.
 */
export function moduleInput<T extends object>(
  type: ClassConstructor<T>,
  plain: Record<string, unknown>,
): T {
  const input = plainToInstance(type, plain);
  const errors = validateSync(input, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    throw new AppException({
      code: ToolErrorCode.INVALID_ARGUMENTS,
      status: HttpStatus.BAD_REQUEST,
      message: `Invalid arguments: ${fieldsOf(errors).join(', ')}.`,
    });
  }
  return input;
}

/** An agency wall-clock time as an ISO instant, or a refusal for the model. */
export function instantOf(local: string, timeZone: string): string {
  const instant = fromLocalDateTime(local, timeZone);
  if (!instant) {
    throw new AppException({
      code: ToolErrorCode.INVALID_ARGUMENTS,
      status: HttpStatus.BAD_REQUEST,
      message: 'Invalid date or time: use YYYY-MM-DDTHH:MM in agency time.',
    });
  }
  return instant.toISOString();
}

/** The assistant's record type names, and the modules' (RECORD_TYPES). */
export const TOOL_RECORD_TYPES = [
  'client',
  'owner',
  'property',
  'deal',
] as const;
export type ToolRecordType = (typeof TOOL_RECORD_TYPES)[number];
export const toModuleRecordType = (type: ToolRecordType) =>
  type.toUpperCase() as Uppercase<ToolRecordType>;
