import { DealStage, ViewingStatus } from '../../src/generated/prisma/client.js';
import { generateHistory } from './history-data.js';
import {
  FLAGGED_VIEWINGS,
  generateHistoryViewings,
} from './history-viewings.js';

const NOW = new Date('2026-11-28T04:00:00Z');
const deals = generateHistory(
  [0, 1, 2, 3].map((index) => ({
    index,
    joinedMonthsAgo: 18,
    suspendedMonthsAgo: null,
    dealsPerMonth: 3,
  })),
  NOW,
);
const viewings = generateHistoryViewings(deals, NOW);
const byKey = new Map(deals.map((deal) => [deal.key, deal]));

describe('history viewings', () => {
  it('covers most of the last twelve months', () => {
    const months = new Set(
      viewings
        .filter((viewing) => viewing.scheduledAt < NOW)
        .map((viewing) => viewing.scheduledAt.toISOString().slice(0, 7)),
    );
    expect(months.size).toBeGreaterThanOrEqual(11);
  });

  it('keeps past viewings inside their deal and future ones confirmed', () => {
    for (const viewing of viewings) {
      const deal = byKey.get(viewing.dealKey);
      expect(deal?.stage).not.toBe(DealStage.NEW);
      if (viewing.scheduledAt >= NOW) {
        expect(viewing.status).toBe(ViewingStatus.CONFIRMED);
      } else {
        expect(viewing.scheduledAt.getTime()).toBeGreaterThan(
          deal!.createdAt.getTime(),
        );
        if (deal!.closedAt) {
          expect(viewing.scheduledAt.getTime()).toBeLessThan(
            deal!.closedAt.getTime(),
          );
        }
      }
    }
  });

  it('has completed viewings with ratings, no-shows and cancellations', () => {
    const count = (status: ViewingStatus) =>
      viewings.filter((viewing) => viewing.status === status).length;
    expect(count(ViewingStatus.COMPLETED)).toBeGreaterThan(50);
    expect(count(ViewingStatus.NO_SHOW)).toBeGreaterThan(0);
    expect(count(ViewingStatus.CANCELLED)).toBeGreaterThan(0);
    for (const viewing of viewings) {
      const completed = viewing.status === ViewingStatus.COMPLETED;
      expect(viewing.rating !== null).toBe(completed);
      expect(viewing.cancelReason !== null).toBe(
        viewing.status === ViewingStatus.CANCELLED,
      );
      if (viewing.rating !== null) {
        expect(viewing.rating).toBeGreaterThanOrEqual(1);
        expect(viewing.rating).toBeLessThanOrEqual(5);
      }
    }
  });

  it('books them in Singapore opening hours', () => {
    for (const viewing of viewings) {
      const hour = (viewing.scheduledAt.getUTCHours() + 8) % 24;
      expect(hour).toBeGreaterThanOrEqual(10);
      expect(hour).toBeLessThanOrEqual(18);
    }
  });

  it('flags some listings at VIEWING with five or more viewings', () => {
    const perDeal = new Map<string, number>();
    for (const viewing of viewings) {
      if (viewing.scheduledAt < NOW) {
        perDeal.set(viewing.dealKey, (perDeal.get(viewing.dealKey) ?? 0) + 1);
      }
    }
    const flagged = [...perDeal].filter(
      ([key, total]) =>
        total >= 5 && byKey.get(key)?.stage === DealStage.VIEWING,
    );
    expect(flagged.length).toBeGreaterThan(0);
    expect(Math.max(...perDeal.values())).toBeLessThanOrEqual(
      FLAGGED_VIEWINGS + 1,
    );
  });
});
