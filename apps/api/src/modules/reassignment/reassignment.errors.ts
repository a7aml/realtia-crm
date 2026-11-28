import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Reassignment error codes. Documented in docs/errors.md. */
export enum ReassignErrorCode {
  INVALID_TARGET = 'REASSIGN_INVALID_TARGET',
  RECORD_NOT_FOUND = 'REASSIGN_RECORD_NOT_FOUND',
  SOURCE_NOT_FOUND = 'REASSIGN_SOURCE_NOT_FOUND',
  NOTHING_TO_MOVE = 'REASSIGN_NOTHING_TO_MOVE',
  PREVIEW_STALE = 'REASSIGN_PREVIEW_STALE',
  CONFLICT_DECISION_REQUIRED = 'REASSIGN_CONFLICT_DECISION_REQUIRED',
  JOB_RUNNING = 'REASSIGN_JOB_RUNNING',
  JOB_NOT_FOUND = 'REASSIGN_JOB_NOT_FOUND',
}

const error = (
  code: ReassignErrorCode,
  status: HttpStatus,
  message: string,
  details: { field: string; message: string }[] = [],
) => new AppException({ code, status, message, details });

export const reassignErrors = {
  /** The target is not an active agent, or a record already belongs to it. */
  invalidTarget: (message: string, records: string[] = []) =>
    error(
      ReassignErrorCode.INVALID_TARGET,
      HttpStatus.BAD_REQUEST,
      message,
      records.map((name) => ({ field: 'records', message: name })),
    ),
  recordNotFound: (ids: string[]) =>
    error(
      ReassignErrorCode.RECORD_NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Some of the selected clients or owners were not found.',
      ids.map((id) => ({ field: 'ids', message: id })),
    ),
  sourceNotFound: () =>
    error(
      ReassignErrorCode.SOURCE_NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'The agent to move work from was not found.',
      [{ field: 'fromAgentId', message: 'Choose an agent.' }],
    ),
  nothingToMove: () =>
    error(
      ReassignErrorCode.NOTHING_TO_MOVE,
      HttpStatus.BAD_REQUEST,
      'There is nothing to move: choose clients or owners, or an agent who has some.',
    ),
  previewStale: () =>
    error(
      ReassignErrorCode.PREVIEW_STALE,
      HttpStatus.CONFLICT,
      'The records changed since the preview. Preview again before confirming.',
    ),
  conflictDecisionRequired: (viewingIds: string[]) =>
    error(
      ReassignErrorCode.CONFLICT_DECISION_REQUIRED,
      HttpStatus.BAD_REQUEST,
      'Choose Keep or Cancel for every overlapping viewing.',
      viewingIds.map((id) => ({ field: 'decisions', message: id })),
    ),
  jobRunning: () =>
    error(
      ReassignErrorCode.JOB_RUNNING,
      HttpStatus.CONFLICT,
      "A reassignment of this agent's work is already running. Wait for it to finish.",
    ),
  jobNotFound: () =>
    error(
      ReassignErrorCode.JOB_NOT_FOUND,
      HttpStatus.NOT_FOUND,
      'Reassignment job not found.',
    ),
};
