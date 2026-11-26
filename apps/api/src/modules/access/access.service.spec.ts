import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { AccessRepository } from './access.repository.js';
import { AccessService } from './access.service.js';

const user = (role: UserRole): AuthUser => ({
  id: 'user-1',
  email: 'a@realtia.test',
  role,
  firstName: 'A',
  lastName: 'B',
  mustChangePassword: false,
});

describe('AccessService.scopeFor', () => {
  const findAgentProfileId =
    vi.fn<(userId: string) => Promise<string | null>>();
  const service = new AccessService({
    findAgentProfileId,
  } as unknown as AccessRepository);

  beforeEach(() => findAgentProfileId.mockReset());

  it('gives an admin the whole agency without a lookup', async () => {
    await expect(service.scopeFor(user(UserRole.ADMIN))).resolves.toEqual({
      kind: 'agency',
    });
    expect(findAgentProfileId).not.toHaveBeenCalled();
  });

  it('scopes an agent to their own profile', async () => {
    findAgentProfileId.mockResolvedValue('profile-1');
    await expect(service.scopeFor(user(UserRole.AGENT))).resolves.toEqual({
      kind: 'agent',
      agentProfileId: 'profile-1',
    });
    expect(findAgentProfileId).toHaveBeenCalledWith('user-1');
  });

  it('refuses an agent without a profile', async () => {
    findAgentProfileId.mockResolvedValue(null);
    await expect(service.scopeFor(user(UserRole.AGENT))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it.each([UserRole.CLIENT, UserRole.OWNER])('refuses %s', async (role) => {
    await expect(service.scopeFor(user(role))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
