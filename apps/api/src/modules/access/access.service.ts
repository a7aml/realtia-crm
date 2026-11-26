import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { AccessRepository } from './access.repository.js';
import type { RecordScope } from './record-scope.js';

/** Resolves the record scope of the signed-in user. */
@Injectable()
export class AccessService {
  constructor(private readonly access: AccessRepository) {}

  /**
   * Admins see the whole agency; agents see their own profile's records.
   * Any other role, or an agent without a profile, is refused: routes that
   * use this already allow only ADMIN and AGENT, so this is a safety net.
   */
  async scopeFor(user: AuthUser): Promise<RecordScope> {
    if (user.role === UserRole.ADMIN) {
      return { kind: 'agency' };
    }
    if (user.role === UserRole.AGENT) {
      const agentProfileId = await this.access.findAgentProfileId(user.id);
      if (agentProfileId) {
        return { kind: 'agent', agentProfileId };
      }
    }
    throw new ForbiddenException();
  }
}
