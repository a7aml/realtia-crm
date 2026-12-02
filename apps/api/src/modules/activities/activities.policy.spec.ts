import { ActivityType } from '../../generated/prisma/client.js';
import { activitiesPolicy, type ActivityViewer } from './activities.policy.js';

const HOUR_MS = 3_600_000;
const admin: ActivityViewer = { userId: 'admin', scope: { kind: 'agency' } };
const agentA: ActivityViewer = {
  userId: 'user-a',
  scope: { kind: 'agent', agentProfileId: 'profile-a' },
};

describe('activitiesPolicy', () => {
  const ownRecord = { agentProfileId: 'profile-a', deleted: false };
  const otherRecord = { agentProfileId: 'profile-b', deleted: false };

  it('shows the activities of records the agent owns; admins all', () => {
    expect(activitiesPolicy.canSee(agentA, ownRecord)).toBe(true);
    expect(activitiesPolicy.canSee(agentA, otherRecord)).toBe(false);
    expect(activitiesPolicy.canSee(admin, otherRecord)).toBe(true);
    expect(
      activitiesPolicy.canSee(admin, { ...otherRecord, deleted: true }),
    ).toBe(false);
  });

  it('lets agents log on their own records, and admins never', () => {
    expect(activitiesPolicy.canLog(agentA, ownRecord)).toBe(true);
    expect(activitiesPolicy.canLog(agentA, otherRecord)).toBe(false);
    expect(activitiesPolicy.canLog(admin, ownRecord)).toBe(false);
  });

  it('lets the author change it for 24 hours', () => {
    const now = new Date();
    const fresh = {
      createdById: 'user-a',
      createdAt: new Date(now.getTime() - 23 * HOUR_MS),
    };
    const old = { ...fresh, createdAt: new Date(now.getTime() - 25 * HOUR_MS) };
    expect(activitiesPolicy.canEdit(agentA, fresh, now)).toBe(true);
    expect(activitiesPolicy.canEdit(agentA, old, now)).toBe(false);
    expect(
      activitiesPolicy.canEdit(
        agentA,
        { ...fresh, createdById: 'user-b' },
        now,
      ),
    ).toBe(false);
    expect(activitiesPolicy.canDelete(agentA, fresh, now)).toBe(true);
    expect(activitiesPolicy.canDelete(agentA, old, now)).toBe(false);
  });

  it('lets admins delete at any time but never edit', () => {
    const now = new Date();
    const old = {
      createdById: 'user-a',
      createdAt: new Date(now.getTime() - 100 * HOUR_MS),
    };
    expect(activitiesPolicy.canDelete(admin, old, now)).toBe(true);
    expect(activitiesPolicy.canEdit(admin, old, now)).toBe(false);
  });

  it('requires a body for notes only', () => {
    expect(activitiesPolicy.needsBody(ActivityType.NOTE)).toBe(true);
    expect(activitiesPolicy.needsBody(ActivityType.CALL)).toBe(false);
  });
});
