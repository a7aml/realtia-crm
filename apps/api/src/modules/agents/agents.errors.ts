import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Agents management error codes. Documented in docs/errors.md. */
export enum AgentErrorCode {
  NOT_FOUND = 'AGENT_NOT_FOUND',
  EMAIL_TAKEN = 'AGENT_EMAIL_TAKEN',
  LICENSE_TAKEN = 'AGENT_LICENSE_TAKEN',
  HAS_HISTORY = 'AGENT_HAS_HISTORY',
  ALREADY_SUSPENDED = 'AGENT_ALREADY_SUSPENDED',
  ALREADY_ACTIVE = 'AGENT_ALREADY_ACTIVE',
}

const fieldConflict = (code: AgentErrorCode, field: string, message: string) =>
  new AppException({
    code,
    message,
    status: HttpStatus.CONFLICT,
    details: [{ field, message }],
  });

export const agentErrors = {
  /** Also used for ids of non-agent users, so admins are never exposed. */
  notFound: () =>
    new AppException({
      code: AgentErrorCode.NOT_FOUND,
      message: 'Agent not found.',
      status: HttpStatus.NOT_FOUND,
    }),
  emailTaken: () =>
    fieldConflict(
      AgentErrorCode.EMAIL_TAKEN,
      'email',
      'An account with this email already exists.',
    ),
  licenseTaken: () =>
    fieldConflict(
      AgentErrorCode.LICENSE_TAKEN,
      'licenseNumber',
      'Another agent already has this license number.',
    ),
  hasHistory: () =>
    new AppException({
      code: AgentErrorCode.HAS_HISTORY,
      message:
        'This agent has signed in or has records, so they cannot be deleted. Suspend them instead.',
      status: HttpStatus.CONFLICT,
    }),
  alreadySuspended: () =>
    new AppException({
      code: AgentErrorCode.ALREADY_SUSPENDED,
      message: 'This agent is already suspended.',
      status: HttpStatus.CONFLICT,
    }),
  alreadyActive: () =>
    new AppException({
      code: AgentErrorCode.ALREADY_ACTIVE,
      message: 'This agent is already active.',
      status: HttpStatus.CONFLICT,
    }),
};
