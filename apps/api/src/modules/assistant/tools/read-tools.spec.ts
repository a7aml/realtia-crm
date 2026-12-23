import type { AgentDashboardService } from '../../agent-dashboard/agent-dashboard.service.js';
import type { SearchService } from '../../search/search.service.js';
import type { ToolContext } from './assistant-tool.js';
import type { AccessService } from '../../access/access.service.js';
import type { NameMatchRepository } from './name-match.repository.js';
import { FindRecordsTool } from './find-records.tool.js';
import { GetMyDayTool } from './get-my-day.tool.js';

const context = { timeZone: 'Asia/Singapore', user: {} } as ToolContext;

const access = {
  scopeFor: vi
    .fn()
    .mockResolvedValue({ kind: 'agent', agentProfileId: 'profile-1' }),
} as unknown as AccessService;

describe('read tools send only allowed fields (ai-assistant.md §7)', () => {
  it('get_my_day: times in agency time, no notes or prices', async () => {
    const dashboard = {
      todayViewings: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'v1',
            scheduledAt: '2026-12-20T07:00:00.000Z',
            endsAt: '2026-12-20T07:30:00.000Z',
            status: 'CONFIRMED',
            property: {
              id: 'p1',
              name: 'Bukit Timah condo',
              price: { amount: '1500000.00', currency: 'SGD' },
            },
            client: { id: 'c1', name: 'John Tan' },
            clientNote: 'Prefers mornings; IC S1234567A',
          },
        ],
      }),
      dueTasks: vi.fn().mockResolvedValue({
        items: [
          {
            id: 't1',
            title: 'Call the bank',
            dueAt: null,
            priority: 'HIGH',
            isOverdue: false,
            relatedTo: { type: 'Client', id: 'c1', name: 'John Tan' },
          },
        ],
      }),
    } as unknown as AgentDashboardService;

    const outcome = await new GetMyDayTool(dashboard).execute({}, context);

    expect(outcome.result).toEqual({
      viewings: [
        {
          id: 'v1',
          start: '2026-12-20T15:00',
          end: '2026-12-20T15:30',
          status: 'CONFIRMED',
          property: { id: 'p1', title: 'Bukit Timah condo' },
          client: { id: 'c1', name: 'John Tan' },
        },
      ],
      tasks: [
        {
          id: 't1',
          title: 'Call the bank',
          due: null,
          priority: 'HIGH',
          overdue: false,
          record: { type: 'client', id: 'c1', name: 'John Tan' },
        },
      ],
    });
    expect(outcome.referencedIds.sort()).toEqual([
      'c1',
      'c1',
      'p1',
      't1',
      'v1',
    ]);
  });

  it('find_records: names and statuses only, filtered by type', async () => {
    const search = {
      find: vi.fn().mockResolvedValue({
        clients: {
          total: 1,
          items: [
            { id: 'c1', name: 'Mei Tan', status: 'ACTIVE', agentName: null },
          ],
        },
        owners: {
          total: 1,
          items: [{ id: 'o1', name: 'Mr Lim', propertyCount: 2 }],
        },
        properties: {
          total: 1,
          items: [
            {
              id: 'p1',
              title: 'Tan Villa',
              status: 'AVAILABLE',
              listingType: 'SALE',
              price: { amount: '2000000.00', currency: 'SGD' },
              shared: true,
            },
          ],
        },
        deals: { total: 0, items: [] },
      }),
    } as unknown as SearchService;
    const closeMatches = vi.fn().mockResolvedValue([]);
    const tool = new FindRecordsTool(search, access, {
      closeMatches,
    } as unknown as NameMatchRepository);

    const all = await tool.execute(
      { query: 'tan', record_type: 'any' },
      context,
    );
    expect(JSON.stringify(all.result)).not.toMatch(/2000000|price/);
    expect(all.result.properties).toEqual([
      { id: 'p1', title: 'Tan Villa', status: 'AVAILABLE', shared: true },
    ]);
    expect(all.referencedIds).toEqual(['c1', 'o1', 'p1']);

    const owners = await tool.execute(
      { query: 'lim', record_type: 'owner' },
      context,
    );
    expect(owners.result).toMatchObject({ clients: [], properties: [] });
    expect(owners.referencedIds).toEqual(['o1']);
  });

  it('lists close spellings by name only, never as found records', async () => {
    const none = { total: 0, items: [] };
    const search = {
      find: vi.fn().mockResolvedValue({
        clients: none,
        owners: none,
        properties: none,
        deals: none,
      }),
    } as unknown as SearchService;
    const closeMatches = vi
      .fn()
      .mockResolvedValue([
        { type: 'client', id: 'c9', label: 'Chloe Ang', similarity: 0.6 },
      ]);
    const tool = new FindRecordsTool(search, access, {
      closeMatches,
    } as unknown as NameMatchRepository);

    const found = await tool.execute(
      { query: 'Cloe Ang', record_type: 'client' },
      context,
    );
    expect(closeMatches).toHaveBeenCalledWith('profile-1', 'Cloe Ang', [
      'client',
    ]);
    expect(found.result).toMatchObject({
      clients: [],
      close_matches: [{ type: 'client', name: 'Chloe Ang' }],
    });
    expect(JSON.stringify(found.result)).not.toContain('c9');
    expect(found.referencedIds).toEqual([]);
  });
});
