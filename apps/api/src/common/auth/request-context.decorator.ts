import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuditSource } from '../../generated/prisma/client.js';

/** Who did what, from where: attached to audit log entries. */
export interface RequestContext {
  actorId: string;
  requestId: string | null;
  ipAddress: string | null;
  /** Who acted for the actor; unset means the user themselves. */
  source?: AuditSource;
}

/**
 * Who a change is recorded for: a signed-in user, or the system (a queue
 * job) with no actor.
 */
export type AuditContext = Omit<RequestContext, 'actorId'> & {
  actorId: string | null;
};

/** A queue job's context: no actor, the job's correlation id. */
export function systemContext(correlationId: string | null): AuditContext {
  return { actorId: null, requestId: correlationId, ipAddress: null };
}

const MAX_REQUEST_ID_LENGTH = 64;
const MAX_IP_LENGTH = 45;

/** Only valid on authenticated routes (the actor is the signed-in user). */
export const ReqContext = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestContext => {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.user) {
      throw new Error('ReqContext used on a route without a signed-in user');
    }
    return {
      actorId: request.user.id,
      requestId:
        typeof request.id === 'string'
          ? request.id.slice(0, MAX_REQUEST_ID_LENGTH)
          : null,
      ipAddress: request.ip?.slice(0, MAX_IP_LENGTH) ?? null,
    };
  },
);
