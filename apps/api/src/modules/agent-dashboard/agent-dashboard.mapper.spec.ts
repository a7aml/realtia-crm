import { DealStage, TaskPriority } from '../../generated/prisma/client.js';
import {
  shorten,
  toDueTask,
  toPipeline,
  toSales,
} from './agent-dashboard.mapper.js';
import type { DueTaskRow } from './agent-dashboard.types.js';

const NOW = new Date('2026-11-18T04:00:00Z');

const task = (overrides: Partial<DueTaskRow>): DueTaskRow => ({
  id: 't1',
  title: 'Call back',
  dueAt: new Date('2026-11-18T06:00:00Z'),
  priority: TaskPriority.MEDIUM,
  recordType: null,
  recordId: null,
  recordName: null,
  ...overrides,
});

describe('agent dashboard mapper', () => {
  it('cuts long text with an ellipsis and keeps short text', () => {
    expect(shorten('x'.repeat(81), 80)).toHaveLength(80);
    expect(shorten('x'.repeat(81), 80)?.endsWith('…')).toBe(true);
    expect(shorten('short', 80)).toBe('short');
    expect(shorten(null, 80)).toBeNull();
  });

  describe('tasks', () => {
    it('is urgent when HIGH priority or overdue', () => {
      expect(toDueTask(task({}), NOW).isUrgent).toBe(false);
      expect(
        toDueTask(task({ priority: TaskPriority.HIGH }), NOW).isUrgent,
      ).toBe(true);
      const overdue = toDueTask(
        task({ dueAt: new Date('2026-11-17T00:00:00Z') }),
        NOW,
      );
      expect(overdue).toMatchObject({ isUrgent: true, isOverdue: true });
    });

    it('names its category after the linked record, or General', () => {
      expect(toDueTask(task({}), NOW)).toMatchObject({
        category: 'General',
        relatedTo: null,
      });
      expect(
        toDueTask(
          task({ recordType: 'Deal', recordId: 'd1', recordName: 'Alpha' }),
          NOW,
        ),
      ).toMatchObject({
        category: 'Deal',
        relatedTo: { type: 'Deal', id: 'd1', name: 'Alpha' },
      });
    });
  });

  it('lists every open stage in order, with exact totals', () => {
    const pipeline = toPipeline(
      [
        { stage: DealStage.OFFER, count: 2, total: '500000.10' },
        { stage: DealStage.NEW, count: 1, total: '1000000.20' },
      ],
      [],
      'SGD',
    );
    expect(pipeline.stages.map((stage) => stage.stage)).toEqual([
      'NEW',
      'VIEWING',
      'OFFER',
      'NEGOTIATION',
      'CONTRACT',
    ]);
    expect(pipeline.stages[1]).toMatchObject({
      count: 0,
      total: { amount: '0.00' },
    });
    expect(pipeline).toMatchObject({
      activeDeals: 3,
      totalValue: { amount: '1500000.30', currency: 'SGD' },
    });
  });

  it('fills months without sales with zero', () => {
    const sales = toSales(
      { number: 2026, totals: { count: 1, value: '5.00' } },
      ['2026-10', '2026-11'],
      [{ month: '2026-11', count: 1, value: '5.00' }],
      'SGD',
      { count: 2, value: '300.00' },
    );
    expect(sales.monthly).toEqual([
      {
        month: '2026-10',
        count: 0,
        value: { amount: '0.00', currency: 'SGD' },
      },
      {
        month: '2026-11',
        count: 1,
        value: { amount: '5.00', currency: 'SGD' },
      },
    ]);
  });
});
