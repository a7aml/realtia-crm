import { DealStage, ViewingStatus } from '../../src/generated/prisma/client.js';
import type { HistoryDeal } from './history-data.js';

/**
 * Pure generator (no database access) for the viewings behind the history
 * deals, so the viewings and listings reports have a year of data: mostly
 * completed viewings with ratings, some no-shows and cancellations, spread
 * over weekdays and opening hours in Singapore time.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
/** Singapore is UTC+8 all year. */
const SGT_OFFSET_HOURS = 8;
const FIRST_HOUR_SGT = 10;
const OPENING_HOURS = 9;
/** Listings flagged in the listings report: 5+ viewings and no offer. */
export const FLAGGED_VIEWINGS = 6;

const FEEDBACK = [
  'Liked the layout; wants to compare with one more unit.',
  'Good light, but the kitchen is smaller than expected.',
  'Very keen. Asked about the maintenance fee.',
  'Location works for school; worried about traffic noise.',
];
const CANCEL_REASONS = [
  'Client had a work conflict.',
  'Owner asked to reschedule.',
  'Client is travelling that week.',
];

export interface HistoryViewing {
  dealKey: string;
  scheduledAt: Date;
  status: ViewingStatus;
  rating: number | null;
  feedback: string | null;
  cancelReason: string | null;
}

/** A Singapore-time slot on the day of `instant`, between 10:00 and 18:30. */
function slot(instant: Date, seed: number): Date {
  const day = new Date(instant.getTime() + SGT_OFFSET_HOURS * HOUR_MS);
  day.setUTCHours(0, 0, 0, 0);
  const hour = FIRST_HOUR_SGT + (seed % OPENING_HOURS);
  const minutes = seed % 2 === 0 ? 0 : 30;
  return new Date(
    day.getTime() + (hour - SGT_OFFSET_HOURS) * HOUR_MS + minutes * 60_000,
  );
}

function pastStatus(seed: number): ViewingStatus {
  if (seed % 7 === 3) return ViewingStatus.NO_SHOW;
  if (seed % 7 === 5) return ViewingStatus.CANCELLED;
  return ViewingStatus.COMPLETED;
}

function viewing(
  dealKey: string,
  scheduledAt: Date,
  status: ViewingStatus,
  seed: number,
): HistoryViewing {
  const completed = status === ViewingStatus.COMPLETED;
  return {
    dealKey,
    scheduledAt,
    status,
    rating: completed ? 3 + (seed % 3) : null,
    feedback: completed ? (FEEDBACK[seed % FEEDBACK.length] ?? null) : null,
    cancelReason:
      status === ViewingStatus.CANCELLED
        ? (CANCEL_REASONS[seed % CANCEL_REASONS.length] ?? null)
        : null,
  };
}

/**
 * Viewings for every deal past NEW, between its opening and its closing
 * (or now). The last past viewing is completed, so the viewing → deal
 * conversion has pairs to count. Every other deal still at VIEWING gets
 * six viewings and, at that stage, no offer: the listings report flags it.
 */
export function generateHistoryViewings(
  deals: HistoryDeal[],
  now: Date,
): HistoryViewing[] {
  const result: HistoryViewing[] = [];
  let atViewingCount = 0;
  deals.forEach((deal, index) => {
    if (deal.stage === DealStage.NEW) return;
    const atViewing = deal.stage === DealStage.VIEWING;
    // Every other deal still at VIEWING, counted among those deals only.
    const flagged = atViewing && atViewingCount++ % 2 === 0;
    const count = flagged
      ? FLAGGED_VIEWINGS
      : deal.lost
        ? 1 + (index % 2)
        : 1 + (index % 3);
    const start = deal.createdAt.getTime() + DAY_MS;
    const end = Math.max(
      Math.min((deal.closedAt ?? now).getTime(), now.getTime()) - DAY_MS,
      start,
    );
    for (let j = 0; j < count; j += 1) {
      const seed = index * 3 + j * 5;
      const at = slot(
        new Date(start + ((end - start) * (j + 1)) / (count + 1)),
        seed,
      );
      if (at.getTime() >= now.getTime()) continue;
      const last = j === count - 1;
      const status =
        last || flagged ? ViewingStatus.COMPLETED : pastStatus(seed);
      result.push(viewing(deal.key, at, status, seed));
    }
    // Some deals at VIEWING have the next one booked.
    if (atViewing && index % 3 === 1) {
      const upcoming = slot(
        new Date(now.getTime() + (1 + (index % 5)) * DAY_MS),
        index,
      );
      result.push(viewing(deal.key, upcoming, ViewingStatus.CONFIRMED, index));
    }
  });
  return result;
}
