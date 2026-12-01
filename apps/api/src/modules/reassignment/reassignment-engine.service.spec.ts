import type { NotificationsService } from '../notifications/notifications.service.js';
import { UserStatus } from '../../generated/prisma/client.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { AuditService } from '../audit/audit.service.js';
import { ReassignmentEngine } from './reassignment-engine.service.js';
import type { ReassignmentRepository } from './reassignment.repository.js';
import type { Plan, Root, TargetAgent } from './reassignment.types.js';

const TARGET: TargetAgent = {
  profileId: 'p-target',
  userId: 'u-target',
  firstName: 'Tia',
  lastName: 'Target',
};
const db = {} as never;
const context = { actorId: 'admin', requestId: null, ipAddress: null };

function setup(dependents?: ReturnType<typeof vi.fn>) {
  const repository = {
    agentByUser: vi.fn(),
    selectedRoots: vi.fn(),
    rootsOfAgent: vi.fn(),
    rootStamps: vi.fn().mockResolvedValue([]),
    dependents: dependents ?? vi.fn(),
    calendarClashes: vi.fn().mockResolvedValue([]),
    viewingStamps: vi.fn().mockResolvedValue([]),
    move: vi.fn(),
    userIdsOf: vi.fn().mockResolvedValue(new Map()),
  };
  const audit = { record: vi.fn() };
  const engine = new ReassignmentEngine(
    repository as unknown as ReassignmentRepository,
    audit as unknown as AuditService,
    { notify: vi.fn() } as unknown as NotificationsService,
  );
  return { engine, repository, audit };
}

async function codeOf(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
  } catch (error) {
    if (error instanceof AppException) return error.code;
    throw error;
  }
  return undefined;
}

const root = (
  id: string,
  agentProfileId: string,
  kind: Root['kind'] = 'client',
): Root => ({
  kind,
  id,
  agentProfileId,
  name: `Name ${id}`,
});

describe('ReassignmentEngine', () => {
  it('needs an active agent as the target', async () => {
    const { engine, repository } = setup();
    repository.agentByUser.mockResolvedValue({
      ...TARGET,
      status: UserStatus.SUSPENDED,
    });
    expect(await codeOf(engine.target('u', db))).toBe(
      'REASSIGN_INVALID_TARGET',
    );
    repository.agentByUser.mockResolvedValue(null);
    expect(await codeOf(engine.target('u', db))).toBe(
      'REASSIGN_INVALID_TARGET',
    );
  });

  it('refuses records already with the target, naming them', async () => {
    const { engine, repository } = setup();
    repository.selectedRoots.mockResolvedValue([
      root('c1', 'p-old'),
      root('c2', 'p-target'),
    ]);
    const error = await engine
      .roots(
        { mode: 'SELECTED', clientIds: ['c1', 'c2'], ownerIds: [] },
        TARGET,
        db,
      )
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).code).toBe('REASSIGN_INVALID_TARGET');
    expect((error as AppException).details).toEqual([
      { field: 'records', message: 'Name c2' },
    ]);
  });

  it('refuses unknown records and moving an agent to themselves', async () => {
    const { engine, repository } = setup();
    repository.selectedRoots.mockResolvedValue([root('c1', 'p-old')]);
    expect(
      await codeOf(
        engine.roots(
          { mode: 'SELECTED', clientIds: ['c1', 'cX'], ownerIds: [] },
          TARGET,
          db,
        ),
      ),
    ).toBe('REASSIGN_RECORD_NOT_FOUND');
    expect(
      await codeOf(
        engine.roots(
          { mode: 'ALL_FROM_AGENT', fromAgentProfileId: 'p-target' },
          TARGET,
          db,
        ),
      ),
    ).toBe('REASSIGN_INVALID_TARGET');
  });

  it('needs a decision for every conflict', () => {
    const { engine } = setup();
    const conflict = { viewingId: 'v1' } as Plan['conflicts'][number];
    expect(() => engine.assertDecisions([conflict], new Map())).toThrow(
      AppException,
    );
    expect(() =>
      engine.assertDecisions([conflict], new Map([['v1', 'KEEP' as const]])),
    ).not.toThrow();
  });

  it('cancels CANCEL conflicts in place and moves the rest, with one audit row per root', async () => {
    const { engine, repository, audit } = setup();
    const plan: Plan = {
      roots: [root('c1', 'p-old'), root('o1', 'p-old', 'owner')],
      clientIds: ['c1'],
      ownerIds: ['o1'],
      propertyIds: ['p1'],
      dealIds: ['d1'],
      viewings: [
        {
          id: 'v1',
          clientId: 'c1',
          agentProfileId: 'p-old',
          scheduledAt: new Date(),
          durationMinutes: 30,
          propertyTitle: 'X',
        },
        {
          id: 'v2',
          clientId: 'c1',
          agentProfileId: 'p-old',
          scheduledAt: new Date(),
          durationMinutes: 30,
          propertyTitle: 'Y',
        },
      ],
      taskIds: ['t1', 't2'],
      conflicts: [{ viewingId: 'v1' } as Plan['conflicts'][number]],
      snapshot: 'x',
    };
    const report = await engine.execute(
      plan,
      TARGET,
      new Map([['v1', 'CANCEL']]),
      context,
      db,
    );
    expect(repository.move).toHaveBeenCalledWith(
      expect.objectContaining({
        viewingIds: ['v2'],
        cancelViewingIds: ['v1'],
        taskIds: ['t1', 't2'],
      }),
      TARGET,
      db,
    );
    expect(report).toEqual({
      clients: 1,
      owners: 1,
      properties: 1,
      openDeals: 1,
      upcomingViewings: 1,
      openTasks: 2,
      cancelledViewings: 1,
    });
    expect(
      audit.record.mock.calls.map(
        (call) => (call[1] as { action: string }).action,
      ),
    ).toEqual(['client.reassigned', 'owner.reassigned']);
  });

  it('changes the snapshot when any affected row changes', async () => {
    const stamp = (iso: string) => [{ id: 'd1', updatedAt: new Date(iso) }];
    const dependents = (iso: string) => ({
      properties: [],
      deals: stamp(iso),
      viewings: [],
      tasks: [],
    });
    const first = setup(
      vi.fn().mockResolvedValue(dependents('2026-11-01T00:00:00Z')),
    );
    const second = setup(
      vi.fn().mockResolvedValue(dependents('2026-11-02T00:00:00Z')),
    );
    const roots = [root('c1', 'p-old')];
    const a = await first.engine.plan(roots, TARGET, new Date(), db);
    const b = await second.engine.plan(roots, TARGET, new Date(), db);
    const again = await first.engine.plan(roots, TARGET, new Date(), db);
    expect(a.snapshot).toMatch(/^[0-9a-f]{64}$/);
    expect(a.snapshot).not.toBe(b.snapshot);
    expect(a.snapshot).toBe(again.snapshot);
  });
});
